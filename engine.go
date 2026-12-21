package main

import (
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

var version = "0.6.10"

const appName = "Orbek"

// Orbek never talks to Discord itself. Everything goes through the "Orbek" plugin inside the Discord app
// (Vencord): it sends the quest list here every couple of seconds and takes back what the user clicked.
// Requests to Discord therefore come from the real Discord client, and the account's token never leaves it.

type Settings struct {
	Lang        string   `json:"lang"`               // "" = the system's
	AutoMode    bool     `json:"autoMode"`           // the user allowed doing quests automatically
	AutoAll     bool     `json:"autoAll"`            // ...and open quests are done without asking
	AutoOnly    string   `json:"autoOnly,omitempty"` // up to 0.2.1: all | orbs | cosmetic (now AutoKinds)
	AutoKinds   []string `json:"autoKinds"`          // which rewards the automat goes for: orbs, cosmetic, ingame, code, other
	AutoTasks   []string `json:"autoTasks"`          // which tasks: video, play, activity, stream
	AutoGames   string   `json:"autoGames"`          // all | only (the games in GameList) | except (all but those)
	GameList    []string `json:"gameList"`
	OpenOnStart bool     `json:"openOnStart"` // show the panel when the program starts
	Autostart   bool     `json:"autostart"`   // start with Windows
	Parallel    int      `json:"parallel"`    // how many quests at once (0 = no limit)
	AutoUpdate  bool     `json:"autoUpdate"`
	RefreshMin  int      `json:"refreshMin"` // how often the plugin reads the quest list again (minutes)
	// Discord activity: on, and what it shows (quest and progress, Orbs you have, Orbs to get, the buttons)
	RpcOn       bool              `json:"rpcOn"`
	RpcQuest    bool              `json:"rpcQuest"`
	RpcOrbs     bool              `json:"rpcOrbs"`
	RpcToGet    bool              `json:"rpcToGet"`
	RpcBtn      bool              `json:"rpcBtn"`
	RpcInit     bool              `json:"rpcInit"` // the choices above have their defaults
	OrbAnim     bool              `json:"orbAnim"` // the Orbs picture moves
	LookInit    bool              `json:"lookInit"`
	Stats       bool              `json:"stats"` // anonymous statistics for the website (on unless switched off)
	StatsInit   bool              `json:"statsInit"`
	ExpiryWarn  bool              `json:"expiryWarn"`  // remind of rewards about to be lost
	ExpiryHours int               `json:"expiryHours"` // how long before the end
	ExpiryInit  bool              `json:"expiryInit"`
	ClickSelf   bool              `json:"clickSelf"` // claiming one by one: the plugin presses "Claim reward" (a captcha stays for the person)
	ClickInit   bool              `json:"clickInit"`
	FastClose   bool              `json:"fastClose"` // the reward window closes at once; a summary of everything comes at the end
	QuestBar    bool              `json:"questBar"`  // Discord's quest bar above the activity is hidden; Orbek's popup shows rewards to claim
	BarInit     bool              `json:"barInit"`
	// when Orbek's popup in Discord shows the rewards waiting to be claimed (any rule that is on shows it)
	PopNew   bool `json:"popNew"`   // a reward came that was not there when the popup was put away
	PopEveryOn bool `json:"popEveryOn"` // again every PopEvery minutes, also after "Later"
	PopEvery int  `json:"popEvery"`   // minutes (1 – 30 days)
	PopEveryInit bool `json:"popEveryInit"`
	PopMin   int  `json:"popMin"`   // only from this many waiting rewards (new / every); 0 or 1 = from one
	PopExp   bool `json:"popExp"`   // a reward ends within ExpiryHours (the reminders' time): shown whatever the count
	PopInit  bool `json:"popInit"`
	FastInit    bool              `json:"fastInit"`
	VencordDir  string            `json:"vencordDir"`         // where the Vencord source is (for installing the plugin)
	OrbTile     string            `json:"orbTile"`            // Discord's own Orbs pictures, as the plugin found them on Discord's quests page:
	OrbGlyph    string            `json:"orbGlyph"`           // the big reward tile and the small white sign
	OrbTiles    map[string]string `json:"orbTiles,omitempty"` // Orbs amount → Discord's tile for it (learnt by the plugin)
	Ambient     string            `json:"ambient"`            // themes and atmosphere (JSON, the panel's own)
	Perf        string            `json:"perf"`               // the performance switches (JSON, the panel's own)
	// Badges (Discord's Game Variety and Game Time profile badges): off until the user turns them on, and only
	// when no quest has anything to do (see badgeReplyLocked). After BadgeFarmer by rico (aboveproof).
	BadgesOn     bool `json:"badgesOn"`
	BadgeVariety bool `json:"badgeVariety"` // Game Variety: games reported as played, up to BadgeGames
	BadgeGames   int  `json:"badgeGames"`
	BadgeTime    bool `json:"badgeTime"` // Game Time: a game shown as running, in real time, up to BadgeHours
	BadgeHours   int  `json:"badgeHours"`
	BadgeInit    bool `json:"badgeInit"`
}

// badgeLedger: what Orbek has reported for the badges so far (badges.json), so a run goes on where it was.
type badgeLedger struct {
	Games  []string `json:"games"`  // game ids reported as played (Game Variety)
	TimeMs int64    `json:"timeMs"` // Game Time reported (ms)
	// where the account was on Discord the last time the plugin could read it (-1: not known)
	DiscordTime   float64 `json:"discordTime"`
	DiscordGames  float64 `json:"discordGames"`
	DiscordStream float64 `json:"discordStream"`
	DiscordAt     int64   `json:"discordAt"`
	// how Discord shows the badges in the user's language: names, tiers, their pictures (the plugin's "look")
	DiscordLook json.RawMessage `json:"discordLook,omitempty"`
}

// BadgeReport: the plugin's part of a report about the badges.
type BadgeReport struct {
	State    string   `json:"state"` // idle | variety | time | wait | error
	Game     string   `json:"game"`  // the game shown as running now (Game Time)
	Err      string   `json:"err"`
	NewGames []string `json:"newGames"` // reported as played since the last report
	TimeMs   int64    `json:"timeMs"`   // Game Time reported since the last report
	Discord  string   `json:"discord"`  // what Discord says about the badges, when the plugin could read it
	Since    int64    `json:"since"`    // Game Time: since when the game is shown
	// the account's own numbers from Discord's badge window (-1: not found): hours, games, hours streamed
	// (nil: the plugin did not say, as older plugins and Phoenix's, which cannot read that window)
	DiscordTime   *float64        `json:"discordTime"`
	DiscordGames  *float64        `json:"discordGames"`
	DiscordStream *float64        `json:"discordStream"`
	Debug         json.RawMessage `json:"debug,omitempty"` // a sample of what the plugin read there, once
	Look          json.RawMessage `json:"look,omitempty"`  // names, tiers and pictures, when they changed
}

// Quest is what the plugin reports (already in a plain shape).
type Quest struct {
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	Game      string   `json:"game"`
	Publisher string   `json:"publisher"`
	Task      string   `json:"task"`
	Target    float64  `json:"target"`
	Progress  float64  `json:"progress"`
	Rewards   []Reward `json:"rewards"`
	Hero      string   `json:"hero"`
	Icon      string   `json:"icon"` // the game's tile
	Starts    int64    `json:"startsAt"`
	Expires   int64    `json:"expiresAt"`
	Enrolled  int64    `json:"enrolledAt"`
	Completed int64    `json:"completedAt"`
	Claimed   int64    `json:"claimedAt"`
	Auto      bool     `json:"auto"` // the plugin knows how to do this kind of task
	// what the task asks, as Discord describes it (shown for tasks Orbek cannot do)
	TaskTitle string `json:"taskTitle"`
	TaskDesc  string `json:"taskDesc"`
	ActApp    string `json:"actApp"`
	ActName   string `json:"actName"`
	ActURL    string `json:"actUrl"`
}

type Reward struct {
	Type int     `json:"type"`
	Name string  `json:"name"`
	Orbs float64 `json:"orbs"`
	Img  string  `json:"img"`
	Vid  string  `json:"vid,omitempty"`  // a film of the reward (cosmetics often have only that)
	Sku  string  `json:"sku,omitempty"`  // the Shop product of a cosmetic
	Deco string  `json:"deco,omitempty"` // an avatar decoration's own picture, shown on the user's avatar
}

const rCollectible, rOrbs = 3, 4

func (q *Quest) orbs() float64 {
	n := 0.0
	for _, r := range q.Rewards {
		if r.Type == rOrbs {
			n += r.Orbs
		}
	}
	return n
}

func (q *Quest) cosmetic() bool {
	for _, r := range q.Rewards {
		if r.Type == rCollectible {
			return true
		}
	}
	return false
}

func (q *Quest) open(now int64) bool {
	return q.Completed == 0 && (q.Expires == 0 || now < q.Expires) && (q.Starts == 0 || now >= q.Starts)
}

// Sync is one report of the plugin.
type Sync struct {
	V          int               `json:"v"`
	User       *BUser            `json:"user"`
	Quests     []Quest           `json:"quests"`
	Loaded     bool              `json:"loaded"` // the plugin has read the list at least once
	Err        string            `json:"err"`
	Orbs       *float64          `json:"orbs"`
	Runs       []RunState        `json:"runs"`
	Queue      []string          `json:"queue"`
	Events     []Event           `json:"events"`
	Desktop    bool              `json:"desktop"` // the Discord app (not a browser): games can be done
	Plugin     string            `json:"plugin"`  // the plugin's version
	Client     string            `json:"client"`  // "phoenix" for the Phoenix plugin (Sunbird); "" for the Vencord one
	Focus      bool              `json:"focus"`   // the Discord window has the focus now (the Vencord plugin says it)
	OrbTile    string            `json:"orbTile"` // Discord's Orbs pictures (from Discord's own page), when the plugin saw them
	OrbGlyph   string            `json:"orbGlyph"`
	OrbTiles   map[string]string `json:"orbTiles,omitempty"`   // Orbs amount → the tile Discord shows with it
	ClaimDebug json.RawMessage   `json:"claimDebug,omitempty"` // how Discord claims (learnt from a claim by hand) and the last try
	OrbDebug   json.RawMessage   `json:"orbDebug,omitempty"`   // what the plugin saw around "Orbs" on Discord's page
	Badge      *BadgeReport      `json:"badge,omitempty"`
	Unseen     []Unseen          `json:"unseen"`                // quests Discord has that the plugin could not read
	EnrollLock int64             `json:"enrollBlockedUntil"`    // Discord locked accepting quests until then (ms), 0: not
}

// Unseen: a quest on Discord's list (or on its Quests page) that the plugin could not read.
type Unseen struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// Problem: why a quest did not work the last time (Code: see the plugins' oops), shown on its card and at the
// top of the Quests page with what to do; Until: when Orbek tries it again by itself (0: in 3 hours).
type Problem struct {
	Code  string `json:"code"`
	Msg   string `json:"msg"`
	At    int64  `json:"at"`
	Until int64  `json:"until"`
}

type BUser struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Avatar string `json:"avatar"`
}

type RunState struct {
	ID         string  `json:"id"`
	Progress   float64 `json:"progress"`
	ProgressAt int64   `json:"progressAt"` // when the progress last changed (the panel counts on from there)
	Note       string  `json:"note"`
	Since      int64   `json:"since"`
}

// Event: something the plugin did, for the journal.
type Event struct {
	K     string `json:"k"` // start | done | fail | stop | enrolled | enrollFail
	ID    string `json:"id"`
	Name  string `json:"name"`
	Msg   string `json:"msg"`
	Code  string `json:"code"`  // fail: why (see Problem)
	Until int64  `json:"until"` // fail: try again from then (ms), when Discord said
}

// Cmd: something the user asked for, waiting to be picked up by the plugin.
type Cmd struct {
	Op  string   `json:"op"` // refresh | enroll | run | stop | stopAll | claim | show
	ID  string   `json:"id,omitempty"`
	IDs []string `json:"ids,omitempty"`
}

type Engine struct {
	dir string
	mu  sync.Mutex
	set Settings
	log *Logger

	last   Sync
	lastAt time.Time // last report of the plugin
	// plugWait: the plugin version just installed; until Discord comes back with it, the old one's
	// version is not shown as "needs an update" (that made the panel offer the update a second time)
	plugWait   string
	plugWaitAt time.Time
	phoenix    bool // Discord runs as Phoenix (no Vencord there: only the Phoenix plugin, through Sunbird)
	sunbird     sunbirdState
	sunbirdBusy bool // the Phoenix plugin is being put into Sunbird
	cmds       []Cmd
	// Two Discords may report at once (the regular one with Vencord and Phoenix). Orbek works with one of them,
	// "active" (key: Sync.Client); the other only gets its events written to the log. See pickClientLocked.
	clients   map[string]*seenClient
	active    string
	want      string    // the client that should become active ...
	wantSince time.Time // ... since when (a switch waits a few seconds, so it does not flap)
	fails      map[string]time.Time // quest → not handed out by the automat before this time
	problems   map[string]Problem   // quest → why it did not work the last time
	unseenLog  map[string]bool      // unreadable quests already written to the log
	badges     badgeLedger
	badge      BadgeReport // the plugin's last word on the badges
	badgeIdle  bool        // no quest has anything to do: the badges may go
	badgeLogged string     // the Game Time game last written to the log
	autoSent   map[string]time.Time // quests handed to the plugin by "do them by themselves"
	upd        updState
	setup      setupState

	quit    chan struct{}
	closing bool // quitting: open windows close themselves

	games      map[string]int64 // games seen in quests (name → last seen)
	gameIcons  map[string]string
	warned     map[string]int64 // quests already reminded of
	alert      expiryAlert      // the last reminder (the panel plays a sound for a new one)
	rpcState   string           // Discord activity: off | noid | idle | nodiscord | badid | refused | ok
	rpcErr     string           // what went wrong the last time, for the settings
	gamesSaved time.Time
	onQuit     func()
	winGen     int
	miniGen    int // the small window's generation: a new one (or the panel opening) closes the older
	apiKey     string
	port       int
}

func newEngine(dir string) *Engine {
	e := &Engine{dir: dir, log: newLogger(dir), fails: map[string]time.Time{}, problems: map[string]Problem{}, unseenLog: map[string]bool{}, autoSent: map[string]time.Time{}, quit: make(chan struct{})}
	e.set = Settings{OpenOnStart: true, AutoUpdate: true}
	readJSON(filepath.Join(dir, "settings.json"), &e.set)
	e.badges.DiscordTime, e.badges.DiscordGames, e.badges.DiscordStream = -1, -1, -1
	readJSON(filepath.Join(dir, "badges.json"), &e.badges)
	if !e.set.BadgeInit {
		e.set.BadgeVariety, e.set.BadgeGames, e.set.BadgeTime, e.set.BadgeHours, e.set.BadgeInit = true, 100, true, 20, true
	}
	if !e.set.RpcInit {
		e.set.RpcQuest, e.set.RpcOrbs, e.set.RpcToGet, e.set.RpcBtn, e.set.RpcInit = true, true, true, true, true
	}
	if !e.set.BarInit {
		e.set.QuestBar, e.set.BarInit = true, true
	}
	if !e.set.PopInit {
		e.set.PopNew, e.set.PopExp, e.set.PopInit = true, true, true
	}
	if !e.set.PopEveryInit { // 0.4.42 kept "off" as popEvery 0
		e.set.PopEveryOn, e.set.PopEveryInit = e.set.PopEvery > 0, true
		if e.set.PopEvery <= 0 {
			e.set.PopEvery = 60
		}
	}
	if !e.set.FastInit {
		e.set.FastClose, e.set.FastInit = true, true
	}
	if !e.set.ClickInit {
		e.set.ClickSelf, e.set.ClickInit = true, true
	}
	if !e.set.ExpiryInit {
		e.set.ExpiryWarn, e.set.ExpiryHours, e.set.ExpiryInit = true, 24, true
	}
	if !e.set.StatsInit {
		e.set.Stats, e.set.StatsInit = true, true
	}
	if !e.set.LookInit {
		e.set.OrbAnim, e.set.LookInit = true, true
	}
	if e.set.RefreshMin <= 0 {
		e.set.RefreshMin = 10
	}
	e.set.migrateFilters()
	e.set.AutoOnly = ""
	e.loadGames()
	return e
}

func (e *Engine) saveSettings() { writeJSON(filepath.Join(e.dir, "settings.json"), e.set) }

// connectedLocked: the plugin reported recently.
func (e *Engine) connectedLocked() bool { return time.Since(e.lastAt) < 12*time.Second }

func (e *Engine) push(c Cmd) {
	e.mu.Lock()
	e.cmds = append(e.cmds, c)
	e.mu.Unlock()
}

type seenClient struct {
	s       Sync
	at      time.Time // its last report
	focusAt time.Time // when it last said its window has the focus
}

func (e *Engine) freshLocked(client string, now time.Time) bool {
	c := e.clients[client]
	return c != nil && now.Sub(c.at) < 12*time.Second
}

// pickClientLocked: which Discord Orbek should work with. One reporting: that one. Both: the regular one
// while its window has the focus (you use it), otherwise Phoenix (started on purpose, through Sunbird).
func (e *Engine) pickClientLocked(now time.Time) string {
	vc, px := e.freshLocked("", now), e.freshLocked("phoenix", now)
	switch {
	case vc && px:
		if now.Sub(e.clients[""].focusAt) < 5*time.Second {
			return ""
		}
		return "phoenix"
	case px:
		return "phoenix"
	case vc:
		return ""
	}
	return e.active
}

// vencordPluginLocked: the version of the Vencord plugin reporting now ("" when no Vencord Discord does).
func (e *Engine) vencordPluginLocked() string {
	if e.freshLocked("", time.Now()) {
		return e.clients[""].s.Plugin
	}
	return ""
}

// clientsLocked: every Discord reporting now, for the panel.
func (e *Engine) clientsLocked() []map[string]any {
	now := time.Now()
	out := []map[string]any{}
	for _, k := range []string{"phoenix", ""} {
		if e.freshLocked(k, now) {
			out = append(out, map[string]any{"client": k, "plugin": e.clients[k].s.Plugin, "active": k == e.active})
		}
	}
	return out
}

// onSync takes a report of the plugin and returns what it should do.
func (e *Engine) onSync(s Sync) map[string]any {
	e.mu.Lock()
	defer e.mu.Unlock()
	now := time.Now()
	wasConnected := e.connectedLocked()
	if e.clients == nil {
		e.clients = map[string]*seenClient{}
	}
	c := e.clients[s.Client]
	if c == nil {
		c = &seenClient{}
		e.clients[s.Client] = c
	}
	c.s, c.at = s, now
	if s.Focus {
		c.focusAt = now
	}
	if e.plugWait != "" && s.Client == "" && !newer(e.plugWait, s.Plugin) {
		e.plugWait = "" // the regular Discord runs the installed plugin now
		// Discord started again after the update, often into the tray (its own "start minimized"): its window to
		// the front, as it was before the restart
		e.cmds = append(e.cmds, Cmd{Op: "focus"})
	}
	if w := e.pickClientLocked(now); w != e.active {
		if !e.freshLocked(e.active, now) {
			e.switchClientLocked(w)
		} else if w != e.want {
			e.want, e.wantSince = w, now
		} else if now.Sub(e.wantSince) >= 4*time.Second {
			e.switchClientLocked(w)
		}
	} else {
		e.want = e.active
	}
	if s.Client != e.active { // the other Discord: its log lines only, nothing to do for it
		e.noteEventsLocked(s.Events)
		e.noteBadgeLocked(s.Badge, false)
		r := e.replyLocked([]Cmd{})
		r["badges"] = map[string]any{"go": false}
		return r
	}
	if !wasConnected {
		name := ""
		if s.User != nil {
			name = s.User.Name
		}
		e.log.OK("L.connected", name)
	}
	for i := range s.Quests { // Discord may name a picture "PLACEHOLDER": that is no picture at all
		s.Quests[i].Icon, s.Quests[i].Hero = realAsset(s.Quests[i].Icon), realAsset(s.Quests[i].Hero)
	}
	e.last, e.lastAt = s, time.Now()
	if len(s.ClaimDebug) > 2 {
		os.WriteFile(filepath.Join(e.dir, "claim-debug.json"), s.ClaimDebug, 0o644)
	}
	for n, u := range s.OrbTiles {
		if strings.HasPrefix(u, "https://") && e.set.OrbTiles[n] != u {
			if e.set.OrbTiles == nil {
				e.set.OrbTiles = map[string]string{}
			}
			e.set.OrbTiles[n] = u
			e.saveSettings()
		}
	}
	if len(s.OrbDebug) > 2 {
		os.WriteFile(filepath.Join(e.dir, "orb-debug.json"), s.OrbDebug, 0o644)
	}
	e.noteGamesLocked(s.Quests)
	for _, f := range []struct{ got, have *string }{{&s.OrbTile, &e.set.OrbTile}, {&s.OrbGlyph, &e.set.OrbGlyph}} {
		if ic := *f.got; ic != "" && ic != *f.have && strings.HasPrefix(ic, "https://") {
			*f.have = ic
			e.saveSettings()
		}
	}
	e.noteEventsLocked(s.Events)
	for _, u := range s.Unseen {
		if !e.unseenLog[u.ID] {
			e.unseenLog[u.ID] = true
			name := u.Name
			if name == "" {
				name = u.ID
			}
			e.log.Warn("L.unseen", name)
		}
	}
	queued := e.autoQueueLocked()
	// quests first: the badges go only while no quest runs, waits or was just handed out
	e.badgeIdle = len(s.Runs) == 0 && len(s.Queue) == 0 && len(e.cmds) == 0 && !queued
	e.noteBadgeLocked(s.Badge, true)
	cmds := e.cmds
	e.cmds = nil
	if cmds == nil {
		cmds = []Cmd{}
	}
	return e.replyLocked(cmds)
}

// switchClientLocked: Orbek works with another Discord from now on.
func (e *Engine) switchClientLocked(to string) {
	from := e.active
	e.active, e.want = to, to
	if c := e.clients[to]; c != nil {
		e.last, e.lastAt = c.s, c.at
	}
	if e.freshLocked(from, time.Now()) { // both are on: say which one Orbek uses now
		if to == "phoenix" {
			e.log.Info("L.usePhoenix")
		} else {
			e.log.Info("L.useVencord")
		}
	}
}

func (e *Engine) noteEventsLocked(evs []Event) {
	for _, ev := range evs {
		switch ev.K {
		case "start":
			delete(e.problems, ev.ID)
			e.log.Info("L.runStart", ev.Name)
		case "done":
			delete(e.problems, ev.ID)
			e.log.OK("L.done", ev.Name)
		case "fail":
			hold := time.Now().Add(3 * time.Hour)
			if ev.Until > 0 { // Discord said when: tried again then (a little after), not in 3 hours
				hold = time.UnixMilli(ev.Until).Add(30 * time.Second)
			}
			e.fails[ev.ID] = hold
			e.problems[ev.ID] = Problem{Code: ev.Code, Msg: ev.Msg, At: time.Now().UnixMilli(), Until: hold.UnixMilli()}
			if ev.Code != "" && ev.Code != "other" { // the reason in words, and what to do, not only Discord's message
				e.log.Warn("L.runFailWhy", ev.Name, tr("pb."+ev.Code), tr("pbFix."+ev.Code))
			} else {
				e.log.Warn("L.runFail", ev.Name, ev.Msg)
			}
		case "stop":
			e.fails[ev.ID] = time.Now().Add(3 * time.Hour) // stopped by hand: "do them by themselves" must not restart it at once
			e.log.Info("L.runStopped", ev.Name)
		case "enrolled":
			e.log.OK("L.enrolled", ev.Name)
		case "enrollFail":
			e.log.Warn("L.enrollFail", ev.Name, ev.Msg)
		case "claimed":
			e.log.OK("L.claimed", ev.Name)
		case "claimSkip":
			e.log.Info("L.claimSkipped", ev.Name)
		case "claimAllDone":
			e.log.OK("L.claimAllDone")
		case "claimNone":
			e.log.Info("L.claimNothing")
		case "claimHand":
			e.log.Info("L.claimHand", ev.Name)
		case "claimFail":
			e.log.Warn("L.claimFail", ev.Name, ev.Msg)
		case "claimLater":
			e.log.Warn("L.claimLater", ev.Name, ev.Msg)
		}
	}
}

func (e *Engine) replyLocked(cmds []Cmd) map[string]any {
	return map[string]any{"badges": e.badgeReplyLocked(), "cmds": cmds, "auto": e.set.AutoMode, "parallel": e.set.Parallel, "autoClick": e.set.ClickSelf, "fastClose": e.set.FastClose, "questBar": e.set.QuestBar, "pop": map[string]any{"new": e.set.PopNew, "every": popEvery(e.set), "min": e.set.PopMin, "exp": e.set.PopExp, "expHours": max(1, e.set.ExpiryHours)}, "refresh": e.set.RefreshMin, "lang": curLang.Load()}
}

// maxRuns: how many quests run at once. The setting, but never more than 10 ("all" included): more at once
// only makes Discord rate-limit everything (the plugins keep the same cap).
func maxRuns(setting int) int {
	if setting <= 0 || setting > 10 {
		return 10
	}
	return setting
}

// stopAllLocked: "Stop all" – what runs and waits now is not handed out again by the automat for a while
// (before, the queued ones came back after 2 minutes).
func (e *Engine) stopAllLocked() {
	hold := time.Now().Add(3 * time.Hour)
	for _, c := range e.clients {
		for _, r := range c.s.Runs {
			e.fails[r.ID] = hold
		}
		for _, id := range c.s.Queue {
			e.fails[id] = hold
		}
	}
	for _, r := range e.last.Runs {
		e.fails[r.ID] = hold
	}
	for _, id := range e.last.Queue {
		e.fails[id] = hold
	}
	e.last.Runs, e.last.Queue = nil, nil // the panel shows them stopped at once; the plugin confirms in a second
	e.cmds = append(e.cmds, Cmd{Op: "stopAll"})
}

// desktopTask: done by the Discord app on the computer itself.
func desktopTask(t string) bool { return t == "PLAY_ON_DESKTOP" || t == "STREAM_ON_DESKTOP" }

// autoQueueLocked: with "do open quests by themselves" on, hands the plugin every quest it can do.
func (e *Engine) autoQueueLocked() bool {
	if !e.set.AutoMode || !e.set.AutoAll || len(e.last.Queue) > 0 || len(e.cmds) > 0 || !e.last.Loaded {
		return false
	}
	if len(e.last.Runs) >= maxRuns(e.set.Parallel) {
		return false
	}
	running := map[string]bool{}
	for k, c := range e.clients {
		if k == e.active || e.freshLocked(k, time.Now()) { // also what the other Discord still does
			for _, r := range c.s.Runs {
				running[r.ID] = true
			}
		}
	}
	for _, r := range e.last.Runs {
		running[r.ID] = true
	}
	now := time.Now().UnixMilli()
	var qs []*Quest
	for i := range e.last.Quests {
		q := &e.last.Quests[i]
		if !q.open(now) || !q.Auto || running[q.ID] || (desktopTask(q.Task) && !e.last.Desktop) {
			continue
		}
		if q.Enrolled == 0 && e.last.EnrollLock > now { // accepting is locked: not tried (it only makes the lock longer)
			continue
		}
		if at, ok := e.autoSent[q.ID]; ok && time.Since(at) < 2*time.Minute {
			continue
		}
		if until, ok := e.fails[q.ID]; ok && time.Now().Before(until) {
			continue
		}
		if !e.set.autoWants(q) {
			continue
		}
		qs = append(qs, q)
	}
	if len(qs) == 0 {
		return false
	}
	sort.Slice(qs, func(i, j int) bool { return exp(qs[i]) < exp(qs[j]) })
	ids := make([]string, len(qs))
	for i, q := range qs {
		ids[i] = q.ID
		e.autoSent[q.ID] = time.Now()
	}
	e.cmds = append(e.cmds, Cmd{Op: "run", IDs: ids})
	e.log.Info("L.autoQueued", len(ids))
	return true
}

// badgeReplyLocked: what the plugin may do for the badges now. Nothing unless they are on and no quest has
// anything to do; Game Variety until BadgeGames games, Game Time until BadgeHours hours.
func (e *Engine) badgeReplyLocked() map[string]any {
	on := e.set.BadgesOn && e.badgeIdle && e.connectedLocked()
	r := map[string]any{"go": on, "on": e.set.BadgesOn}
	if !on {
		return r
	}
	// the goal counts what the account already has on Discord too (what Orbek added may already be in it:
	// then Orbek stops a little early, never late)
	have := float64(len(e.badges.Games)) + max(0, e.badges.DiscordGames)
	if left := e.set.BadgeGames - int(have); e.set.BadgeVariety && left > 0 {
		r["variety"] = min(left, 20) // a batch at a time; the next once Orbek has it
		r["done"] = e.badges.Games   // not reported twice
	}
	if e.set.BadgeTime && float64(e.badges.TimeMs)/3_600_000+max(0, e.badges.DiscordTime) < float64(e.set.BadgeHours) {
		r["time"] = true
	}
	return r
}

// noteBadgeLocked takes the plugin's report about the badges: new games and time into the ledger, the state
// for the panel, the log when something changed.
func (e *Engine) noteBadgeLocked(b *BadgeReport, active bool) {
	if b == nil {
		return
	}
	changed := false
	if len(b.NewGames) > 0 {
		have := map[string]bool{}
		for _, id := range e.badges.Games {
			have[id] = true
		}
		n := 0
		for _, id := range b.NewGames {
			if id != "" && !have[id] {
				have[id] = true
				e.badges.Games = append(e.badges.Games, id)
				n++
			}
		}
		if n > 0 {
			e.log.OK("L.badgeGames", n, len(e.badges.Games))
			changed = true
		}
	}
	if b.TimeMs > 0 {
		e.badges.TimeMs += b.TimeMs
		changed = true
	}
	for _, f := range []struct {
		got  *float64
		have *float64
	}{{b.DiscordTime, &e.badges.DiscordTime}, {b.DiscordGames, &e.badges.DiscordGames}, {b.DiscordStream, &e.badges.DiscordStream}} {
		if f.got != nil && *f.got >= 0 && *f.got != *f.have { // a number read now (a miss keeps the last one)
			*f.have = *f.got
			e.badges.DiscordAt = time.Now().UnixMilli()
			changed = true
		}
	}
	if len(b.Look) > 2 && string(b.Look) != string(e.badges.DiscordLook) {
		e.badges.DiscordLook = append(json.RawMessage(nil), b.Look...)
		changed = true
	}
	if len(b.Debug) > 2 {
		os.WriteFile(filepath.Join(e.dir, "badge-debug.json"), b.Debug, 0o644)
	}
	if !active { // the other Discord: its reported games and time count, its state does not (it only waits)
		if changed {
			writeJSON(filepath.Join(e.dir, "badges.json"), e.badges)
		}
		return
	}
	if b.Err != "" && b.Err != e.badge.Err {
		e.log.Warn("L.badgeErr", b.Err)
	}
	if b.State == "time" && b.Game != "" && b.Game != e.badgeLogged { // once per game, not on every report
		e.badgeLogged = b.Game
		e.log.Info("L.badgeTime", b.Game)
	}
	discord := e.badge.Discord
	e.badge = *b
	e.badge.NewGames, e.badge.TimeMs, e.badge.Debug, e.badge.Look = nil, 0, nil, nil
	if e.badge.Discord == "" {
		e.badge.Discord = discord
	}
	if changed {
		writeJSON(filepath.Join(e.dir, "badges.json"), e.badges)
	}
}

// badgeViewLocked: the Badges page's numbers.
func (e *Engine) badgeViewLocked() map[string]any {
	return map[string]any{
		"games": len(e.badges.Games), "timeMs": e.badges.TimeMs, "idle": e.badgeIdle,
		"state": e.badge.State, "game": e.badge.Game, "since": e.badge.Since, "err": e.badge.Err, "discord": e.badge.Discord,
		"discordTime": e.badges.DiscordTime, "discordGames": e.badges.DiscordGames, "discordStream": e.badges.DiscordStream, "discordAt": e.badges.DiscordAt,
		"look": e.badges.DiscordLook,
	}
}

// popEvery: how often the rewards popup comes back, in minutes (0 = not at all)
func popEvery(s Settings) int {
	if !s.PopEveryOn {
		return 0
	}
	return max(1, s.PopEvery)
}

func exp(q *Quest) int64 {
	if q.Expires == 0 {
		return 1 << 62
	}
	return q.Expires
}

// run keeps the bridge file in place: it tells the plugin where to find this program.
func (e *Engine) run() {
	e.log.Info("L.started", version)
	e.writeBridge()
	go e.updateLoop()
	go usageLoop(e.quit)
	go e.discordLoop()
	go e.statsLoop("orbek")
	go e.expiryLoop()
	go e.phoenixLoop()
	t := time.NewTicker(30 * time.Second)
	defer t.Stop()
	for {
		select {
		case <-e.quit:
			return
		case <-t.C:
			e.writeBridge()
		}
	}
}

// bridgePath: a fixed place the plugin knows (%APPDATA%\Orbek\bridge.json).
func bridgePath() string {
	if p := os.Getenv("ORBEK_BRIDGE"); p != "" {
		return p
	}
	base, err := os.UserConfigDir()
	if err != nil {
		return ""
	}
	return filepath.Join(base, "Orbek", "bridge.json")
}

func (e *Engine) writeBridge() {
	p := bridgePath()
	if p == "" {
		return
	}
	os.MkdirAll(filepath.Dir(p), 0o700)
	exe, _ := os.Executable()
	e.mu.Lock()
	b := map[string]any{"port": e.port, "key": e.apiKey, "exe": exe, "pid": os.Getpid(), "version": version}
	e.mu.Unlock()
	raw, _ := json.Marshal(b)
	if old, _ := os.ReadFile(p); string(old) != string(raw) {
		os.WriteFile(p, raw, 0o600)
	}
	// where.json stays after the program ends: the plugin's "Open Orbek" starts it from there
	where, _ := json.Marshal(map[string]any{"exe": exe})
	if old, _ := os.ReadFile(filepath.Join(filepath.Dir(p), "where.json")); string(old) != string(where) {
		os.WriteFile(filepath.Join(filepath.Dir(p), "where.json"), where, 0o600)
	}
}

func (e *Engine) shutdown() {
	select {
	case <-e.quit:
	default:
		close(e.quit)
	}
	if p := bridgePath(); p != "" {
		var b struct {
			Pid int `json:"pid"`
		}
		if readJSON(p, &b) == nil && b.Pid == os.Getpid() {
			os.Remove(p)
		}
	}
}

// quitApp: the user closes the program. Its windows go too: an open panel sees "closing" within a
// second and closes itself, and whatever is still running of what Orbek started is ended.
func (e *Engine) quitApp() {
	e.mu.Lock()
	again := e.closing
	e.closing = true
	e.mu.Unlock()
	if again {
		return
	}
	time.Sleep(1500 * time.Millisecond)
	closeOurWindows()
	if e.onQuit != nil {
		e.onQuit()
	}
}

// restartSelf starts this program again (after the data folder was changed); the new copy takes over
// the port and key, so an open panel carries on.
func (e *Engine) restartSelf(arg string) error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	e.mu.Lock()
	gen := e.winGen
	e.mu.Unlock()
	cmd := exec.Command(exe, "--tray", arg)
	cmd.Env = append(os.Environ(), "ORBEK_KEY="+e.apiKey, "ORBEK_GEN="+strconv.Itoa(gen), "ORBEK_PORT="+strconv.Itoa(e.port))
	if err := cmd.Start(); err != nil {
		return err
	}
	go func() {
		time.Sleep(300 * time.Millisecond)
		if e.onQuit != nil {
			e.onQuit()
		}
	}()
	return nil
}

// phoenixLoop: looks every 10 s whether Discord runs as Phoenix (the panel then says what to do), and keeps
// the bridge in Orbek's Phoenix plugin storage current. Plugin updates: by themselves while Phoenix is not running,
// asked in the panel while it is (together with Vencord's when both need one).
func (e *Engine) phoenixLoop() {
	t := time.NewTicker(10 * time.Second)
	defer t.Stop()
	for {
		on := phoenixRunning()
		sb := findSunbird()
		e.mu.Lock()
		if on && !e.phoenix {
			if sb.Installed != "" {
				e.log.Info("L.phoenixSunbird")
			} else {
				e.log.Warn("L.phoenix")
			}
		}
		e.phoenix = on
		e.sunbird = sb
		// Phoenix not running: an older Phoenix plugin is brought up to date at once, without asking – Sunbird
		// loads it at Phoenix's next start, nothing has to restart. While Phoenix runs, the panel asks (it restarts).
		auto := !on && !e.sunbirdBusy && sb.Installed != "" && sb.Installed != "?" && newer(sb.Latest, sb.Installed)
		if auto {
			e.sunbirdBusy = true
		}
		e.mu.Unlock()
		if auto {
			if err := e.installSunbird(); err != nil {
				e.log.Warn("L.sunbirdFail", err)
			}
			e.mu.Lock()
			e.sunbirdBusy = false
			e.mu.Unlock()
		}
		e.sunbirdTick()
		select {
		case <-e.quit:
			return
		case <-t.C:
		}
	}
}

// plugWaitLocked: the plugin version Orbek just installed while Discord is still starting with it.
func (e *Engine) plugWaitLocked() string {
	if e.plugWait != "" && time.Since(e.plugWaitAt) < 3*time.Minute {
		return e.plugWait
	}
	return ""
}

// plugStuckLocked: installed a while ago, but Discord still runs the old plugin (Discord not restarted,
// or it loads Vencord from somewhere else).
func (e *Engine) plugStuckLocked() bool {
	vp := e.vencordPluginLocked()
	return e.plugWait != "" && time.Since(e.plugWaitAt) >= 3*time.Minute && vp != "" && newer(e.plugWait, vp)
}

// realAsset: a picture's address, or "" when it is not a real picture (Discord fills some quests'
// picture fields with the word "PLACEHOLDER", and the address built from it shows a question mark).
func realAsset(u string) string {
	if !strings.HasPrefix(u, "https://") || strings.HasSuffix(strings.ToUpper(u), "/PLACEHOLDER") {
		return ""
	}
	return u
}
