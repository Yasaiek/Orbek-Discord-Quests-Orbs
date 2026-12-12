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
	"strings"
)

// Orbek for Discord Phoenix, through Sunbird (https://github.com/sunbird-tools/sunbird).
//
// Phoenix is Discord's new app rebuilt in Rust: no Electron, so no Vencord. Sunbird loads plugins into it, and
// Orbek's Phoenix plugin (plugin/sunbird/orbek.js) talks to this program the same way the Vencord one does.
// Sunbird keeps its things in its "home": %LOCALAPPDATA%\DiscordPhoenix\sunbird (Sunbird 0.8), or
// <Discord install>\phoenix\sunbird (newer Sunbird). In the home:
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

// activeSunbirdHome: the home Sunbird uses for the Discord its launcher starts, which it saves in
// %LOCALAPPDATA%\Sunbird\discord.txt (a phoenix-<version> build folder, or the install holding them).
// Since Sunbird 0.8.2 the Phoenix of a regular Discord install (its folder holds Update.exe) keeps the home in
// that install's Phoenix data folder, <install>\phoenix\sunbird, and Sunbird does not carry the old
// %LOCALAPPDATA%\DiscordPhoenix\sunbird over; Phoenix from Sunbird's own mirror keeps the old one.
// "" when Sunbird has not saved a Discord yet.
func activeSunbirdHome() string {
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
	root := p
	if strings.HasPrefix(strings.ToLower(filepath.Base(p)), "phoenix-") {
		root = filepath.Dir(p)
	}
	if fileExists(filepath.Join(root, "Update.exe")) {
		return filepath.Join(root, "phoenix", "sunbird")
	}
	return filepath.Join(local, "DiscordPhoenix", "sunbird")
}

// sunbirdHomes: the Sunbird homes on this computer, the one Sunbird uses first (even before Sunbird has made
// it); with Sunbird installed but never started yet, the one Sunbird 0.8 will make.
func sunbirdHomes() []string {
	local := os.Getenv("LOCALAPPDATA")
	if local == "" {
		return nil
	}
	cands := []string{filepath.Join(local, "DiscordPhoenix", "sunbird")}
	for _, f := range []string{"Discord", "DiscordPTB", "DiscordCanary", "DiscordDevelopment"} {
		cands = append(cands, filepath.Join(local, f, "phoenix", "sunbird"))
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
	for _, f := range []string{"Discord", "DiscordPTB", "DiscordCanary", "DiscordDevelopment"} {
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

// removeSunbird takes the plugin out of Sunbird (its storage stays).
func (e *Engine) removeSunbird() {
	for _, h := range sunbirdHomes() {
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
