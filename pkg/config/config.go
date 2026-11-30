package config

import "strings"

// HelperSocketName returns the per-application unix socket filename used to
// talk to the privileged helper.
func HelperSocketName(appName string) string {
	return "bitmask-helper-" + strings.ToLower(appName) + ".sock"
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
