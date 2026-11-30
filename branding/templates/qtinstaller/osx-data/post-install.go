package main

import (
	"bytes"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"os"
	"os/exec"
	"os/user"
	"path/filepath"
	"strconv"
	"strings"
	"text/template"
)

/* Outline
 * runs as root and setup the bitmask-helper privileged helper on macOS
 * needs to perform the following steps:
 *  1. check if running as root
 *  2. setup the plist file with the correct path to bitmask-helper
 *  3. install plist file in location
 *  4. while doing the above make sure that existing helper is not running and removed
 */
const (
	helperName = "bitmask-helper"

	// -action flag values
	actionInstall   = "install"
	actionUninstall = "uninstall"

	// listening socket flag values
	socketUid = "socket-uid"
	socketGid = "socket-gid"
)

var plistTemplate = template.Must(template.New("plist").Parse(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>WorkingDirectory</key>
	<string>{{ .Path }}</string>
	<key>StandardOutPath</key>
	<string>{{ .Path }}/helper/bitmask-helper.log</string>
	<key>StandardErrorPath</key>
	<string>{{ .Path }}/helper/bitmask-helper-err.log</string>
	<key>GroupName</key>
	<string>daemon</string>
	<key>RunAtLoad</key>
	<true/>
	<key>SessionCreate</key>
	<true/>
	<key>KeepAlive</key>
    <true/>
    <key>ThrottleInterval</key>
    <integer>5</integer>
    <key>Label</key>
    <string>{{ .Label }}</string>
    <key>ProgramArguments</key>
    <array>
        <string>{{ .Path }}/bitmask-helper</string>
        <string>-socket-uid</string>
        <string>{{.Uid}}</string>
        <string>-socket-gid</string>
        <string>{{.Gid}}</string>
    </array>
</dict>
</plist>`))

type service struct {
	label     string
	plistPath string
	uid       int
	gid       int
}

func main() {
	if os.Geteuid() != 0 {
		log.Fatal("not running as root")
	}

	action := flag.String("action", "", "install or uninstall")
	appName := flag.String("appname", "", "name of the application this helper is installed for")
	uid := flag.Int(socketUid, 0, "Helper unix socket UID")
	gid := flag.Int(socketGid, 0, "Helper unix socket GID")
	flag.Parse()

	if *appName == "" || *action == "" {
		log.Fatal("-action and -appname flags cannot be empty")
	}
	if *appName == "." || *appName == ".." || strings.ContainsAny(*appName, `/\`) {
		log.Fatalf("invalid -appname %q", *appName)
	}

	logFile := filepath.Join("/tmp", fmt.Sprintf("%s-%s.log", *appName, *action))
	if err := setupLogFile(logFile); err != nil {
		log.Fatal(err)
	}
	log.Printf("running action: %s", *action)

	s := service{
		label:     "se.leap.Helper." + *appName,
		plistPath: filepath.Join("/Library/LaunchDaemons", "se.leap.helper."+*appName+".plist"),
		uid:       *uid,
		gid:       *gid,
	}

	var err error
	switch *action {
	case actionInstall:
		err = s.install()
	case actionUninstall:
		err = s.uninstall()
	default:
		err = fmt.Errorf("unknown action supplied: %s", *action)
	}
	if err != nil {
		log.Fatal(err)
	}
}

func (s service) install() error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	appDir := filepath.Dir(exe)
	if _, err := os.Stat(filepath.Join(appDir, "Contents")); err != nil {
		return fmt.Errorf("could not find path to .app bundle: %w", err)
	}

	// clean up first so we start from clean state always
	if err := s.remove(); err != nil {
		return err
	}

	paths := []string{
		filepath.Join(appDir, helperName),
		filepath.Join(appDir, "helper"),
	}

	for _, path := range paths {
		if err := os.Chown(path, 0, 0); err != nil {
			return fmt.Errorf("changing ownership of %s: %w", path, err)
		}
	}

	if err := createSocketDir(s.uid, s.gid); err != nil {
		return fmt.Errorf("creating sockets dir: %w", err)
	}

	plist, err := s.renderPlist(appDir)
	if err != nil {
		return err
	}
	if err := os.WriteFile(s.plistPath, plist, 0644); err != nil {
		return fmt.Errorf("writing plist file %s: %w", s.plistPath, err)
	}
	if err := launchctl("bootstrap", "system", s.plistPath); err != nil {
		return fmt.Errorf("loading launchd daemon: %w", err)
	}
	return nil
}

func (s service) uninstall() error {
	return s.remove()
}

func (s service) remove() error {
	if err := launchctl("bootout", "system/"+s.label); err != nil {
		log.Printf("helper %s is not loaded: %v", s.label, err)
	}
	if err := os.Remove(s.plistPath); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("removing helper plist: %w", err)
	}
	return nil
}

func (s service) renderPlist(appDir string) ([]byte, error) {
	data := struct {
		Path  string
		Label string
		Uid   int
		Gid   int
	}{
		Path:  appDir,
		Label: s.label,
		Uid:   s.uid,
		Gid:   s.gid,
	}

	var buf bytes.Buffer
	if err := plistTemplate.Execute(&buf, data); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func launchctl(args ...string) error {
	out, err := exec.Command("launchctl", args...).CombinedOutput()
	if err != nil {
		return fmt.Errorf("launchctl %s: %w: %s", strings.Join(args, " "), err, strings.TrimSpace(string(out)))
	}
	return nil
}

// createSocketDir creates the leap config dir and the sockets dir inside the
// home of the user the helper is installed for, so that the helper can put its
// unix socket there.
func createSocketDir(uid, gid int) error {
	u, err := user.LookupId(strconv.Itoa(uid))
	if err != nil {
		return err
	}
	leapDir := filepath.Join(u.HomeDir, ".config", "leap")
	socketDir := filepath.Join(leapDir, "sockets")
	if err := os.MkdirAll(socketDir, 0750); err != nil {
		return err
	}
	for _, dir := range []string{leapDir, socketDir} {
		if err := os.Chown(dir, uid, gid); err != nil {
			return err
		}
	}
	return nil
}

func setupLogFile(logFile string) error {
	f, err := os.Create(logFile)
	if err != nil {
		return err
	}
	log.SetOutput(io.MultiWriter(os.Stdout, f))
	return nil
}
