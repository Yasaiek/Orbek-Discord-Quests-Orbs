package main

import (
	"fmt"
	"strconv"
	"strings"
	"time"
)

// What the tray window (traywin_windows.go) shows, collected in one go so that drawing never waits for a lock.

type trayRun struct {
	Name, Reward string
	Icon, Img    string // pictures from Discord's CDN, as the panel shows them
	Orbs         bool   // the reward is Orbs: Orbek's own picture of them
	Cur, Target  float64
}

type trayModel struct {
	trayInfo
	User                string
	Claim               int // rewards waiting to be claimed
	ClaimNames          string
	Runs                []trayRun
	Next                string
	Badge               string // the game shown for the badges when no quest runs
	Orbs, ToGet         int64  // Orbs: -1 = not known
	Open                int
	Auto, AutoAllowed   bool // quests are done by themselves; the user allowed doing them at all
	Badges, Rpc, Warn   bool
	Use                 Usage
	UpdState, UpdLatest string
}

// joinShort lists up to n names and says how many more there are.
func joinShort(names []string, n int) string {
	if len(names) > n {
		return strings.Join(names[:n], ", ") + " +" + strconv.Itoa(len(names)-n)
	}
	return strings.Join(names, ", ")
}

// liveProgress: Discord reports game minutes about once a minute; between reports it is counted on, as in the panel.
func liveProgress(q *Quest, r RunState, now time.Time) float64 {
	p := max(q.Progress, r.Progress)
	if ago := now.UnixMilli() - r.ProgressAt; (desktopTask(q.Task) || q.Task == "PLAY_ACTIVITY") && r.ProgressAt > 0 && ago > 0 && ago < 120000 {
		p += float64(ago) / 1000
	}
	return min(q.Target, p)
}

func (e *Engine) trayModel() trayModel {
	now := time.Now()
	m := trayModel{trayInfo: e.trayState(), Use: currentUsage(), Orbs: -1}
	e.mu.Lock()
	defer e.mu.Unlock()
	s := e.set
	m.AutoAllowed, m.Auto, m.Badges, m.Rpc, m.Warn = s.AutoMode, s.AutoMode && s.AutoAll, s.BadgesOn, s.RpcOn, s.ExpiryWarn
	m.UpdState, m.UpdLatest = e.upd.State, e.upd.Latest
	if e.last.User != nil {
		m.User = e.last.User.Name
	}
	if !m.Connected {
		return m // the last report may be hours old
	}
	if e.last.Orbs != nil {
		m.Orbs = int64(*e.last.Orbs)
	}
	ms, quests, claim := now.UnixMilli(), map[string]*Quest{}, []string{}
	for i := range e.last.Quests {
		q := &e.last.Quests[i]
		quests[q.ID] = q
		if q.open(ms) {
			m.Open++
			m.ToGet += int64(q.orbs())
		}
		if q.Completed > 0 && q.Claimed == 0 && (q.Expires == 0 || q.Expires > ms) {
			claim = append(claim, q.Name)
		}
	}
	m.Claim, m.ClaimNames = len(claim), joinShort(claim, 2)
	for _, r := range e.last.Runs {
		q := quests[r.ID]
		if q == nil {
			continue
		}
		t := trayRun{Name: q.Name, Icon: realAsset(firstNonEmpty(q.Icon, q.Hero)), Cur: liveProgress(q, r, now), Target: q.Target}
		if n := q.orbs(); n > 0 {
			t.Reward, t.Orbs = fmt.Sprintf("%d Orbs", int(n)), true
		} else if len(q.Rewards) > 0 {
			t.Reward, t.Img = q.Rewards[0].Name, realAsset(q.Rewards[0].Img)
		}
		m.Runs = append(m.Runs, t)
	}
	var next []string
	for _, id := range e.last.Queue {
		if q := quests[id]; q != nil {
			next = append(next, q.Name)
		}
	}
	m.Next = joinShort(next, 2)
	if s.BadgesOn && e.badgeIdle && e.badge.State == "time" {
		m.Badge = e.badge.Game
	}
	return m
}

// groupNum writes 48210 as "48 210".
func groupNum(n int64) string {
	s := strconv.FormatInt(n, 10)
	for i := len(s) - 3; i > 0 && s[i-1] != '-'; i -= 3 {
		s = s[:i] + "\u00a0" + s[i:]
	}
	return s
}
