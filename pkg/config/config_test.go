package config

import "testing"

func TestSnapName(t *testing.T) {
	t.Setenv("SNAP_NAME", "bitmask-vpn")
	if got := SnapName("riseup-vpn"); got != "bitmask-vpn" {
		t.Fatalf("SnapName() = %q, want %q", got, "bitmask-vpn")
	}

	t.Setenv("SNAP_NAME", "")
	if got := SnapName("riseup-vpn"); got != "riseup-vpn" {
		t.Fatalf("SnapName() = %q, want fallback %q", got, "riseup-vpn")
	}
}
