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

// phoenixPIDs: the processes of Discord Phoenix, its new app rebuilt in Rust (no Vencord there: Orbek's
// Phoenix plugin runs through Sunbird). Phoenix is Discord.exe from the install's phoenix-<version> folder,
// next to the app-<version> folder of the regular (Electron) Discord, or from Sunbird's DiscordPhoenix\app;
// after Sunbird installs the build it supports, the exe is DiscordDevelopment.exe.
func phoenixPIDs() []uint32 {
	snap, err := windows.CreateToolhelp32Snapshot(windows.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return nil
	}
	defer windows.CloseHandle(snap)
	var out []uint32
	var pe windows.ProcessEntry32
	pe.Size = uint32(unsafe.Sizeof(pe))
	for err = windows.Process32First(snap, &pe); err == nil; err = windows.Process32Next(snap, &pe) {
		switch strings.ToLower(windows.UTF16ToString(pe.ExeFile[:])) {
		case "discord.exe", "discordptb.exe", "discordcanary.exe", "discorddevelopment.exe":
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
		p := strings.ToLower(windows.UTF16ToString(buf[:n]))
		if err == nil && (strings.Contains(p, `\phoenix-`) || strings.Contains(p, `\discordphoenix\app\`)) {
			out = append(out, pe.ProcessID)
		}
	}
	return out
}

func phoenixRunning() bool { return len(phoenixPIDs()) > 0 }

// killPhoenix closes Discord Phoenix only (the regular Discord, also Discord.exe, stays).
func killPhoenix() {
	pids := phoenixPIDs()
	for _, pid := range pids {
		if h, err := windows.OpenProcess(windows.PROCESS_TERMINATE, false, pid); err == nil {
			windows.TerminateProcess(h, 0)
			windows.CloseHandle(h)
		}
	}
	if len(pids) > 0 {
		time.Sleep(2 * time.Second)
	}
}

// dialDiscord connects to the Discord client's local pipe number i.
func dialDiscord(i int) (net.Conn, error) {
	timeout := 2 * time.Second
	return winio.DialPipe(`\\.\pipe\discord-ipc-`+strconv.Itoa(i), &timeout)
}
