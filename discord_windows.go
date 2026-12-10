//go:build windows

package main

import (
	"net"
	"strconv"
	"strings"
	"time"
	"unsafe"

	"github.com/Microsoft/go-winio"
	"golang.org/x/sys/windows"
)

// phoenixRunning: Discord runs as Phoenix, its new app rebuilt in Rust. Phoenix has no Vencord, so the
// plugin cannot start in it. Phoenix is Discord.exe from the install's phoenix-<version> folder, next to
// the app-<version> folder of the regular (Electron) Discord.
func phoenixRunning() bool {
	snap, err := windows.CreateToolhelp32Snapshot(windows.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return false
	}
	defer windows.CloseHandle(snap)
	var pe windows.ProcessEntry32
	pe.Size = uint32(unsafe.Sizeof(pe))
	for err = windows.Process32First(snap, &pe); err == nil; err = windows.Process32Next(snap, &pe) {
		switch strings.ToLower(windows.UTF16ToString(pe.ExeFile[:])) {
		case "discord.exe", "discordptb.exe", "discordcanary.exe":
		default:
			continue
		}
		h, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, pe.ProcessID)
		if err != nil {
			continue
		}
		buf := make([]uint16, windows.MAX_LONG_PATH)
		n := uint32(len(buf))
		err = windows.QueryFullProcessImageName(h, 0, &buf[0], &n)
		windows.CloseHandle(h)
		if err == nil && strings.Contains(strings.ToLower(windows.UTF16ToString(buf[:n])), `\phoenix-`) {
			return true
		}
	}
	return false
}

// dialDiscord connects to the Discord client's local pipe number i.
func dialDiscord(i int) (net.Conn, error) {
	timeout := 2 * time.Second
	return winio.DialPipe(`\\.\pipe\discord-ipc-`+strconv.Itoa(i), &timeout)
}
