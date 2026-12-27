package main

import (
	"strings"
	"testing"
)

func TestBrowsersPreferEdge(t *testing.T) {
	list := browsers(func(name string) string {
		if name == "ProgramFiles" {
			return `C:\Program Files`
		}
		return ""
	})
	if len(list) != 2 || !strings.HasSuffix(list[0], "msedge.exe") || list[1] != `C:\Program Files\Google\Chrome\Application\chrome.exe` {
		t.Fatal(list)
	}
}

func TestDataStaysNextToTheProgram(t *testing.T) {
	if args := strings.Join(arguments(`E:\Folio\Folio-Data`), " "); !strings.Contains(args, `--user-data-dir=E:\Folio\Folio-Data`) || !strings.Contains(args, "--app="+site) {
		t.Fatal(args)
	}
}
