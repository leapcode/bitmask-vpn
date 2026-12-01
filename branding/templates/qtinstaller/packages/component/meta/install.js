/****************************************************************************
**
** Copyright (C) 2020 LEAP Encryption Access Project
**
****************************************************************************/

function majorVersion(str)
{
    return parseInt(str.split(".", 1));
}

// from: https://forum.qt.io/topic/114975/qt-installerframework-is-altering-my-string-slashes
var Dir = new function () {
    this.toNativeSeparator = function (path) {
        if (installer.value("os") == "win")
            return path.replace(/\//g, '\\');
        return path;
    }
};

function cancelInstaller(message)
{
    installer.setDefaultPageVisible(QInstaller.Introduction, false);
    installer.setDefaultPageVisible(QInstaller.TargetDirectory, false);
    installer.setDefaultPageVisible(QInstaller.ComponentSelection, false);
    installer.setDefaultPageVisible(QInstaller.ReadyForInstallation, false);
    installer.setDefaultPageVisible(QInstaller.StartMenuSelection, false);
    installer.setDefaultPageVisible(QInstaller.PerformInstallation, false);
    installer.setDefaultPageVisible(QInstaller.LicenseCheck, false);

    var abortText = "<font color='red'>" + message +"</font>";
    installer.setValue("FinishedText", abortText);
}

function Component() {
    if (systemInfo.productType === "macos") {
        var uid = installer.execute("/usr/bin/id", ["-u"])[0]
        var gid = installer.execute("/usr/bin/id", ["-g"])[0]
        installer.setValue("HelperSocketUid", uid.trim())
        installer.setValue("HelperSocketGid", gid.trim())

        console.log("UID: " + uid)
        console.log("GID: " + gid)
    }

    installer.gainAdminRights();

    console.log("OS: " + systemInfo.productType);
    console.log("Kernel: " + systemInfo.kernelType + "/" + systemInfo.kernelVersion);

    installer.setDefaultPageVisible(QInstaller.TargetDirectory, false);

    // Check whether OS is supported.
    // start installer with -v to see debug output

    var validOs = false;

    if (systemInfo.kernelType === "winnt") {
        if (majorVersion(systemInfo.kernelVersion) >= 6)
            validOs = true;
    } else if (systemInfo.kernelType === "darwin") {
        if (majorVersion(systemInfo.kernelVersion) >= 11)
            validOs = true;
    } else {
        if (systemInfo.productType !== "ubuntu"
                || systemInfo.productVersion !== "20.04") {
            QMessageBox["warning"]("os.warning", "Installer",
                                   "Note that the binaries are only tested on Ubuntu 20.04",
                                   QMessageBox.Ok);
        }
        validOs = true;
    }

    if (!validOs) {
        cancelInstaller("Installation on " + systemInfo.prettyProductName + " is not supported");
        return;
    }
    console.log("CPU Architecture: " +  systemInfo.currentCpuArchitecture);

    if (systemInfo.productType === "windows") {
        installer.addWizardPage(component, "InstallForAllUsersCheckBoxForm", QInstaller.LicenseCheck);
    }
}

Component.prototype.createOperations = function ()
{
    if (systemInfo.productType === "macos") {
        preInstallOSX();
    }
    if (systemInfo.productType === "windows") {
        preInstallWindows();
    }
    // This will actually install the files
    component.createOperations();

    // And now our custom actions.
    // See https://doc.qt.io/qtinstallerframework/operations.html for reference
    //
    // We can also use this to register different components (different architecture for instance)
    // See https://doc.qt.io/qtinstallerframework/qt-installer-framework-systeminfo-packages-root-meta-installscript-qs.html

    console.log("installForAllUsers value: " + installer.value("installForAllUsers"));
    if (systemInfo.productType === "windows") {
        postInstallWindows();
        if (installer.value("installForAllUsers") === "true") {
            installForAllUsersWindows()
        }
    } else if (systemInfo.productType === "macos") {
        postInstallOSX();
    } else {
        postInstallLinux();
    }
}

Component.prototype.beginInstallation = function ()
{
    if (systemInfo.productType !== "macos")
        return

    var targetDir = installer.value("TargetDir")
    var appName = installer.value("Name")
    var existing = [
        targetDir + "/" + appName + ".app",
        targetDir + "/" + appName // legacy wrapper layout
    ]

    var found = false
    for (var i = 0; i < existing.length; i++) {
        if (installer.fileExists(existing[i]))
            found = true
    }
    if (!found)
        return

    var result = QMessageBox.warning(
        "removeExistingApp.warning",
        "Existing installation found",
        "An existing " + appName + " installation will be removed before installing this version. Continue?",
        QMessageBox.Ok | QMessageBox.Cancel)

    if (result !== QMessageBox.Ok) {
        installer.setCanceled()
        throw new Error("Installation canceled by user")
    }

    for (var i = 0; i < existing.length; i++)
        installer.execute("/bin/rm", ["-rf", existing[i]])
}

// This helper always exits 0, even when the file or dir is already gone
function addOSXRemoval(path) {
    component.addElevatedOperation(
        "Execute", "{0}", "/bin/sh", "-c",
        "rm -rf \"$$1\" >/dev/null 2>&1 || true", "sh", path
    );
}

function preInstallWindows() {
    console.log("Pre-installation for Windows: check for running bitmask");
    component.addOperation(
        "Execute", "{1}", "powershell", "-NonInteractive", "-NoProfile", "-command", "try {Get-Process $BINNAME -ErrorAction Stop} catch { exit 1}",
        "errormessage=It seems that an old $APPNAME client is running. Please exit the app and run this installer again.",
    );
    /* Remove-Service only introduced in PS 6.0 */
    component.addElevatedOperation(
        "Execute", "{0}", "powershell", "-NonInteractive", "-NoProfile", "-command",
        "try {Get-Service bitmask-helper-v2} catch {exit 0}; try {Stop-Service bitmask-helper-v2} catch {}; try {$$srv = Get-Service bitmask-helper-v2; if ($$srv.Status -eq 'Running') {exit 1} else {exit 0};} catch {exit 0}",
        "errormessage=It seems that bitmask-helper-v2 service is running, and we could not stop it. Please manually uninstall any previous $APPNAME client and run this installer again.",
    );
}

function postInstallWindows() {
    // TODO - we probably need to package different flavors of the installer for windows 8, arm, i386 etc, and change the installer we ship too.
    var openVpnMsi = Dir.toNativeSeparator(installer.value("TargetDir") + "/openvpn-installer.msi")
    console.log("Installing OpenVPN binaries and service");
    component.addElevatedOperation("Execute", "{0}", "msiexec", "/i", openVpnMsi, "ADDLOCAL=OpenVPN.Service,OpenVPN,Drivers,Drivers.TAPWindows6,Drivers.Wintun", "/passive")
    console.log("Adding shortcut entries...");
    component.addElevatedOperation("Mkdir", "@StartMenuDir@");
    component.addElevatedOperation("CreateShortcut", "@TargetDir@\\$BINNAME.exe", "@StartMenuDir@\\$APPNAME.lnk", "workingDirectory=@TargetDir@", "iconPath=@TargetDir@\\icon.ico", "description=Start $APPNAME");

    // TODO I think this one is not being created because the path doesn't exist yet. We might want to do this by hooking on the installation finished signal instead.
    component.addElevatedOperation(
        "CreateShortcut",
        "@TargetDir@\\Uninstall-$APPNAME.exe",
        "@StartMenuDir@\\Uninstall.lnk"
    );
}

function installForAllUsersWindows() {
    component.addElevatedOperation(
        "Execute", "{0}", "powershell", "-NonInteractive", "-NoProfile", "-command",
        "try {New-LocalGroup -Name 'OpenVPN Administrators' -Description 'Group to allow use of openvpn' -ErrorAction Stop} catch [Microsoft.PowerShell.Commands.GroupExistsException] { exit 0 }",
        "errormessage=Unable to create the 'OpenVPN Administrators' group.",
        "UNDOEXECUTE", "{0}", "powershell", "-NonInteractive", "-NoProfile", "-command",
        "try { Remove-LocalGroup -Name 'OpenVPN Administrators' -ErrorAction Stop } catch [Microsoft.PowerShell.Commands.GroupNotFoundException] { exit 0 }",
        "errormessage=Unable to remove the 'OpenVPN Administrator' group."
    );

    component.addElevatedOperation(
        "Execute", "{0}", "powershell", "-NonInteractive", "-NoProfile", "-command",
        "$$users=(Get-LocalUser | Select-Object Name | where {$$_.Name -NotMatch 'Administrator' -and $$_.Name -NotMatch 'Guest' -and $$_.Name -NotMatch 'DefaultAccount' -and $$_.Name -NotMatch 'WDAGUtilityAccount'}); try {Add-LocalGroupMember -Group 'OpenVPN Administrators' -Member $$users -ErrorAction Stop} catch [Microsoft.PowerShell.Commands.MemberExistsException] {exit 0}",
        "errormessage=Unable to add users to the 'OpenVPN Administrators' group."
    );
}

function preInstallOSX() {
    console.log("Pre-installation for OSX: check for running bitmask");
    component.addOperation(
        "Execute", "{1}", "pgrep", "bitmask-vpn$$", /* $$$$ is escaped by python template: the old app binary was called bitmask-vpn */ 
        "errormessage=It seems that an old RiseupVPN client is running. Please exit the app and run this installer again.",
    );
    component.addOperation(
        "Execute", "{1}", "pgrep", "bitmask$$", /* $$$$ is escaped by python template: we don't want to catch bitmask app */
        "errormessage=It seems RiseupVPN, CalyxVPN or LibraryVPN are running. Please exit the app and run this installer again.",
        "UNDOEXECUTE", "{1}", "pgrep", "bitmask$$", /* $$$$ is escaped: we dont want bitmask app */
        "errormessage=It seems RiseupVPN, CalyxVPN or LibraryVPN are running. Please exit the app before trying to run the uninstaller again."
    );

    var targetDir = installer.value("TargetDir")

    // Remove the old maintenance tool left by previous installers. The other
    // Qt IFW leftovers are safe to remove after installation in script.qs
    var stale = [
        targetDir + "/uninstall.app",
        targetDir + "/uninstall.app.new",
        targetDir + "/uninstall.ini",
        targetDir + "/uninstall.dat",
        targetDir + "/uninstall.dat.new",
        targetDir + "/installer.dat"
    ]
    for (var i = 0; i < stale.length; i++) {
        addOSXRemoval(stale[i])
    }
    // Do not remove installerResources here, the new archives are extracted
    // into it before these operations run
}

function postInstallOSX() {
    var uid = installer.value("HelperSocketUid")
    var gid = installer.value("HelperSocketGid")
    console.log("Post-installation for OSX");
    // The install action removes any existing helper first, so it is safe on
    // first install and when upgrading.
    component.addElevatedOperation(
        "Execute", "{0}",
        "@TargetDir@/$APPNAME.app/post-install", "-action=install", "-appname=@ProductName@", "-socket-uid=" + uid, "-socket-gid=" + gid,
        "errormessage=There was an error during the post-installation script, things might be broken. Please report this error and attach the /tmp/$APPNAME-install.log file.",
        "UNDOEXECUTE",
        "@TargetDir@/$APPNAME.app/post-install", "-action=uninstall", "-appname=@ProductName@"
    );
}

function postInstallLinux() {
    console.log("Post-installation for GNU/Linux");
    console.log("Maybe you want to use your package manager instead?");
    component.addOperation("AppendFile", "/tmp/bitmask-installer.log", "this is a test - written from the installer");
}

function uninstallWindows() {
    console.log("uninstall for windows: remove openvpn administrators group")

    component.addElevatedOperation(
        "Execute", "{0}", "powershell", "-NonInteractive", "-NoProfile", "-command",
        "Remove-LocalGroup -Name 'OpenVPN Administrator' -ErrorAction Ignore",
    );
}
