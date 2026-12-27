// Folio for Windows, portable. Starts Folio in its own window with the Edge or Chrome that is already on the PC.
// Everything Folio stores stays in the folder "Folio-Data" next to this program, so the folder can be moved or put on a USB stick.
package main

import (
	"os"
	"os/exec"
	"path/filepath"
)

const site = "https://foliospace.pages.dev/workspace/"

// browsers lists the usual places of Edge and Chrome, for all users and for the current user.
func browsers(env func(string) string) []string {
	var list []string
	for _, program := range []string{`Microsoft\Edge\Application\msedge.exe`, `Google\Chrome\Application\chrome.exe`} {
		for _, base := range []string{"ProgramFiles(x86)", "ProgramFiles", "ProgramW6432", "LocalAppData"} {
			if dir := env(base); dir != "" {
				list = append(list, dir+`\`+program)
			}
		}
	}
	return list
}

func firstFile(paths []string) string {
	for _, path := range paths {
		if info, err := os.Stat(path); err == nil && !info.IsDir() {
			return path
		}
	}
	return ""
}

func arguments(data string) []string {
	return []string{"--app=" + site, "--user-data-dir=" + data, "--no-first-run", "--no-default-browser-check", "--window-size=1280,860"}
}

func main() {
	self, err := os.Executable()
	if err != nil {
		message("Folio could not find its own folder.")
		return
	}
	data := filepath.Join(filepath.Dir(self), "Folio-Data")
	if err := os.MkdirAll(data, 0o700); err != nil {
		message("Folio cannot write to this folder. Move Folio.exe to a folder of your own, for example Documents or a USB stick, and start it again.")
		return
	}
	browser := firstFile(browsers(os.Getenv))
	if browser == "" {
		message("Folio needs Microsoft Edge or Google Chrome. Please install one of them and start Folio again.")
		return
	}
	if err := exec.Command(browser, arguments(data)...).Start(); err != nil {
		message("Folio could not be started: " + err.Error())
	}
}
