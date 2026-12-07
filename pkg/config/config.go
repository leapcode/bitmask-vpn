package config

import (
	"os"
	"strings"
)

// HelperSocketName returns the per-application unix socket filename used to
// talk to the privileged helper.
func HelperSocketName(appName string) string {
	return "bitmask-helper-" + strings.ToLower(appName) + ".sock"
}

// SnapName returns the snap name when running inside a snap. The snap name
// is independent of the selected provider, so multi-provider builds must not
// use the provider binary name to locate snap apps.
func SnapName(fallback string) string {
	if name := os.Getenv("SNAP_NAME"); name != "" {
		return name
	}
	return fallback
}

type ProviderCfg struct {
	Provider             string
	ApplicationName      string
	BinaryName           string
	Auth                 string
	APIURL               string
	GeolocationAPI       string
	APIVersion           int
	CaCert               []byte
	STUNServers          []string
	CountryCodeLookupURL string
}

var ProviderConfig = &ProviderCfg{}

func init() {
	if ProviderConfig == nil {
		ProviderConfig = &ProviderCfg{}
	}
}
