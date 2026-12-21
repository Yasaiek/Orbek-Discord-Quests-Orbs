package main

import (
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

// Orbek for Discord Phoenix, through Sunbird (https://github.com/sunbird-tools/sunbird).
//
// Phoenix is Discord's new app rebuilt in Rust: no Electron, so no Vencord. Sunbird loads plugins into it, and
// Orbek's Phoenix plugin (plugin/sunbird/orbek.js) talks to this program the same way the Vencord one does.
// Sunbird keeps its things in its "home": %LOCALAPPDATA%\DiscordPhoenix\sunbird (Sunbird 0.8), for
// the Phoenix of a regular Discord install <Discord install>\phoenix\sunbird (Sunbird 0.8.2), and with newer Discord
// builds <Discord install>-PhoenixData\sunbird (Sunbird 0.8.5). In the home:
//   plugins\orbek.js       the plugin, started with Discord
//   storage\orbek.json     the plugin's storage: Orbek writes {"bridge": {port, key}} there, because a Phoenix
//                          plugin cannot read files (the Vencord plugin reads %APPDATA%\Orbek\bridge.json)
//   repos.json, plugin-sources.json   this project's releases as a plugin repository, so Sunbird updates it too
// Sunbird reads these when Discord starts: a new plugin or bridge takes effect at the next start through Sunbird.

//go:embed plugin/sunbird/orbek.js
var sunbirdFS embed.FS

const sunbirdPlugin = "orbek"

// sunbirdIndex: the plugin list this project's latest release carries (external.json), Sunbird's address for it.
const sunbirdIndex = "https://github.com/Yasaiek/Orbek-Discord-Quests-Orbs/releases/latest/download/external.json"

var reHeaderVer = regexp.MustCompile(`(?m)^// @version[ \t]+([0-9.]+)`)

func sunbirdSource() []byte {
	raw, _ := sunbirdFS.ReadFile("plugin/sunbird/orbek.js")
	return raw
}

// sunbirdPluginVersion: the version of the Phoenix plugin this program carries.
func sunbirdPluginVersion() string {
	if m := reHeaderVer.FindSubmatch(sunbirdSource()); m != nil {
		return string(m[1])
	}
	return ""
}

func sunbirdExe() string { return filepath.Join(os.Getenv("LOCALAPPDATA"), "Sunbird", "sunbird.exe") }

// startSunbird starts Discord Phoenix through Sunbird's launcher, so its plugins load.
func startSunbird() {
	if fileExists(sunbirdExe()) {
		exec.Command(sunbirdExe()).Start()
	}
}

func fileExists(p string) bool { _, err := os.Stat(p); return err == nil }

// discordFlavours: the folders of the regular Discord installs in %LOCALAPPDATA%.
var discordFlavours = []string{"Discord", "DiscordPTB", "DiscordCanary", "DiscordDevelopment"}

// activeDiscord: the Discord Sunbird's launcher starts, which it saves in %LOCALAPPDATA%\Sunbird\discord.txt
// (a phoenix-<version> build folder, which may be gone after an update, or the install holding them).
// "" when Sunbird has not saved a Discord yet.
func activeDiscord() string {
	local := os.Getenv("LOCALAPPDATA")
	if local == "" {
		return ""
	}
	b, err := os.ReadFile(filepath.Join(local, "Sunbird", "discord.txt"))
	if err != nil {
		return ""
	}
	p := strings.TrimSpace(string(b))
	if p == "" {
		return ""
	}
	if fi, err := os.Stat(p); err == nil && !fi.IsDir() {
		p = filepath.Dir(p) // the Discord.exe itself
	}
	return filepath.Clean(p)
}

// activeDiscordRoot: the regular Discord install (its folder holds Update.exe) the active Discord belongs to,
// "" for Phoenix from Sunbird's own mirror.
func activeDiscordRoot() string {
	root := activeDiscord()
	if root == "" {
		return ""
	}
	if strings.HasPrefix(strings.ToLower(filepath.Base(root)), "phoenix-") {
		root = filepath.Dir(root)
	}
	if !fileExists(filepath.Join(root, "Update.exe")) {
		return ""
	}
	return root
}

// activeSunbirdHome: the home Sunbird uses for the active Discord. Since Sunbird 0.8.2 the Phoenix of a regular
// Discord install keeps it in that install's Phoenix data folder (phoenixData), and Sunbird does not carry the old
// %LOCALAPPDATA%\DiscordPhoenix\sunbird over; Phoenix from Sunbird's own mirror keeps the old one.
// "" when Sunbird has not saved a Discord yet.
func activeSunbirdHome() string {
	if activeDiscord() == "" {
		return ""
	}
	if root := activeDiscordRoot(); root != "" {
		return filepath.Join(phoenixData(root), "sunbird")
	}
	return filepath.Join(os.Getenv("LOCALAPPDATA"), "DiscordPhoenix", "sunbird")
}

// phoenixData: the folder Phoenix keeps the data of the Discord install root in, the parent of Sunbird's home.
// Newer Discord builds keep it beside the install, in <install>-PhoenixData, and move <install>\phoenix there at
// each start; Sunbird (0.8.5 and newer) follows as soon as that folder is there. Older builds: <install>\phoenix.
func phoenixData(root string) string {
	moved := filepath.Clean(root) + "-PhoenixData"
	if fi, err := os.Stat(moved); err == nil && fi.IsDir() {
		return moved
	}
	return filepath.Join(root, "phoenix")
}

// sunbirdSetAside: homes no longer in use, left by Discord's move to <install>-PhoenixData: <install>\phoenix\sunbird
// made anew by an older Sunbird, and the ones Discord set aside as <install>-PhoenixData.unmerged-<n>, newest first.
// Sunbird copies from the set-aside ones whatever its home lacks, so nothing is installed into them, but
// a removed plugin has to go from them too, or it would come back.
func sunbirdSetAside() []string {
	local := os.Getenv("LOCALAPPDATA")
	if local == "" {
		return nil
	}
	roots := []string{}
	for _, f := range discordFlavours {
		roots = append(roots, filepath.Join(local, f))
	}
	if r := activeDiscordRoot(); r != "" && !strings.EqualFold(filepath.Dir(r), filepath.Clean(local)) {
		roots = append(roots, r) // a Discord installed somewhere else
	}
	var out []string
	for _, root := range roots {
		data := filepath.Clean(root) + "-PhoenixData"
		if phoenixData(root) != data {
			continue
		}
		if h := filepath.Join(root, "phoenix", "sunbird"); fileExists(h) {
			out = append(out, h)
		}
		entries, _ := os.ReadDir(filepath.Dir(data))
		aside := map[int]string{}
		var ns []int
		for _, e := range entries {
			num, ok := strings.CutPrefix(e.Name(), filepath.Base(data)+".unmerged-")
			n, err := strconv.Atoi(num)
			if h := filepath.Join(filepath.Dir(data), e.Name(), "sunbird"); ok && err == nil && fileExists(h) {
				aside[n] = h
				ns = append(ns, n)
			}
		}
		sort.Sort(sort.Reverse(sort.IntSlice(ns)))
		for _, n := range ns {
			out = append(out, aside[n])
		}
	}
	return out
}

// sunbirdHomes: the Sunbird homes on this computer, the one Sunbird uses first (even before Sunbird has made
// it); with Sunbird installed but never started yet, the one Sunbird 0.8 will make.
func sunbirdHomes() []string {
	local := os.Getenv("LOCALAPPDATA")
	if local == "" {
		return nil
	}
	cands := []string{filepath.Join(local, "DiscordPhoenix", "sunbird")}
	for _, f := range discordFlavours {
		cands = append(cands, filepath.Join(phoenixData(filepath.Join(local, f)), "sunbird"))
	}
	var out []string
	active := activeSunbirdHome()
	if active != "" {
		out = append(out, active)
	}
	for _, c := range cands {
		if fileExists(c) && !strings.EqualFold(c, active) {
			out = append(out, c)
		}
	}
	if len(out) == 0 && fileExists(sunbirdExe()) {
		out = append(out, cands[0])
	}
	return out
}

// phoenixInstalled: a Discord Phoenix install, from Sunbird's mirror or Discord's own early access.
func phoenixInstalled() bool {
	local := os.Getenv("LOCALAPPDATA")
	if local == "" {
		return false
	}
	if fileExists(filepath.Join(local, "DiscordPhoenix", "app")) {
		return true
	}
	for _, f := range discordFlavours {
		builds, _ := filepath.Glob(filepath.Join(local, f, "phoenix-*"))
		sort.Strings(builds)
		for _, b := range builds {
			if fileExists(filepath.Join(b, "discord_media.exe")) || fileExists(filepath.Join(b, "discord-packaging.json")) {
				return true
			}
		}
	}
	return false
}

type sunbirdState struct {
	Launcher  bool   `json:"launcher"`  // Sunbird is installed
	Phoenix   bool   `json:"phoenix"`   // a Phoenix install is on this computer
	Installed string `json:"installed"` // Orbek's Phoenix plugin in Sunbird, its version ("" = not there)
	Latest    string `json:"latest"`    // the Phoenix plugin this program carries
}

func findSunbird() sunbirdState {
	st := sunbirdState{Launcher: fileExists(sunbirdExe()), Phoenix: phoenixInstalled(), Latest: sunbirdPluginVersion()}
	homes := sunbirdHomes()
	if a := activeSunbirdHome(); a != "" {
		homes = []string{a} // what Sunbird loads; a copy left in an older home does not count
	}
	for _, h := range homes {
		if b, err := os.ReadFile(filepath.Join(h, "plugins", sunbirdPlugin+".js")); err == nil {
			if m := reHeaderVer.FindSubmatch(b); m != nil {
				st.Installed = string(m[1])
			} else {
				st.Installed = "?"
			}
			break
		}
	}
	return st
}

// installSunbird puts the Phoenix plugin into every Sunbird home, with the bridge and this project's releases as
// its update source. Discord need not be closed: Sunbird reads them at its next start.
func (e *Engine) installSunbird() error {
	homes := sunbirdHomes()
	if len(homes) == 0 {
		return errors.New("Sunbird is not installed: get it from https://sunbird.tools, start Discord through it once, then try again")
	}
	for _, h := range homes {
		if err := writeSunbirdPlugin(h); err != nil {
			return err
		}
		e.writeSunbirdBridge(h)
		addSunbirdRepo(h)
	}
	e.mu.Lock()
	e.sunbird = findSunbird()
	e.mu.Unlock()
	e.log.OK("L.sunbirdInstalled", sunbirdPluginVersion())
	return nil
}

func writeSunbirdPlugin(home string) error {
	dir := filepath.Join(home, "plugins")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	dst := filepath.Join(dir, sunbirdPlugin+".js")
	if err := os.WriteFile(dst+".tmp", sunbirdSource(), 0o644); err != nil {
		return err
	}
	return os.Rename(dst+".tmp", dst)
}

// writeSunbirdBridge: the port and key in the plugin's storage, when they differ from what is there.
func (e *Engine) writeSunbirdBridge(home string) {
	e.mu.Lock()
	b := map[string]any{"port": e.port, "key": e.apiKey}
	e.mu.Unlock()
	path := filepath.Join(home, "storage", sunbirdPlugin+".json")
	store := map[string]json.RawMessage{}
	if raw, err := os.ReadFile(path); err == nil {
		json.Unmarshal(raw, &store)
	}
	nb, _ := json.Marshal(b)
	if string(store["bridge"]) == string(nb) {
		return
	}
	store["bridge"] = nb
	out, _ := json.Marshal(store)
	os.MkdirAll(filepath.Dir(path), 0o700)
	if os.WriteFile(path+".tmp", out, 0o600) == nil {
		os.Rename(path+".tmp", path)
	}
}

// addSunbirdRepo: this project in repos.json, and orbek's source in plugin-sources.json.
func addSunbirdRepo(home string) {
	var repos []string
	readJSON(filepath.Join(home, "repos.json"), &repos)
	if !contains(repos, sunbirdIndex) {
		writeJSON(filepath.Join(home, "repos.json"), append(repos, sunbirdIndex))
	}
	sources := map[string]string{}
	readJSON(filepath.Join(home, "plugin-sources.json"), &sources)
	if sources[sunbirdPlugin] != sunbirdIndex {
		sources[sunbirdPlugin] = sunbirdIndex
		writeJSON(filepath.Join(home, "plugin-sources.json"), sources)
	}
}

// removeSunbird takes the plugin out of Sunbird, the set-aside homes too (its storage stays).
func (e *Engine) removeSunbird() {
	for _, h := range append(sunbirdHomes(), sunbirdSetAside()...) {
		os.Remove(filepath.Join(h, "plugins", sunbirdPlugin+".js"))
		sources := map[string]string{}
		if readJSON(filepath.Join(h, "plugin-sources.json"), &sources) == nil {
			if _, ok := sources[sunbirdPlugin]; ok {
				delete(sources, sunbirdPlugin)
				writeJSON(filepath.Join(h, "plugin-sources.json"), sources)
			}
		}
	}
}

// sunbirdTick keeps the bridge in the Phoenix plugin's storage current wherever the plugin is installed
// (updates of the plugin itself are asked in the panel, like the Vencord one's).
func (e *Engine) sunbirdTick() {
	for _, h := range sunbirdHomes() {
		if fileExists(filepath.Join(h, "plugins", sunbirdPlugin+".js")) {
			e.writeSunbirdBridge(h)
		}
	}
}

// restartPhoenix closes Discord Phoenix and starts it again through Sunbird, so the new plugin loads (a plain
// start of Phoenix would leave Sunbird's plugins out).
func restartPhoenix() {
	killPhoenix()
	startSunbird()
}

// bridgeKey: the key the plugins use, kept from run to run (the Phoenix plugin gets it only when Discord
// starts, so a new key at every Orbek start would cut it off until then).
func bridgeKey(dir string) string {
	p := filepath.Join(dir, "bridge-key")
	if b, err := os.ReadFile(p); err == nil {
		if k := strings.TrimSpace(string(b)); len(k) == 32 { // randHex(32): 32 hex characters
			if _, err := hex.DecodeString(k); err == nil {
				return k
			}
		}
	}
	k := randHex(32)
	os.WriteFile(p, []byte(k), 0o600)
	return k
}
