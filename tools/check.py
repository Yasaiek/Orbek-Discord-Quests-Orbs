"""Starts a built Orbek.exe with everything it writes in a temporary folder, and checks that it works: the panel's page, the
plugin's bridge, a setting, a second start, taking over from the previous version (as after an update) and quitting.
Usage: python tools/check.py Orbek.exe 0.7.0 [the previous Orbek.exe]"""
import http.client, json, os, shutil, subprocess, sys, tempfile, time
exe, version, old = sys.argv[1], sys.argv[2], (sys.argv + [""])[3]
root = tempfile.mkdtemp(); key = "0123456789abcdef" * 2; port = 47999; mine = os.path.join(root, "Orbek.exe")
data = open(exe, "rb").read().lower()
for dll in (b"vcruntime140", b"msvcp140"):
    assert dll + b".dll" not in data, dll.decode() + " would have to be installed"
for d in ("local", "roaming", "home", "data"): os.makedirs(os.path.join(root, d))
json.dump({"autoUpdate": False, "stats": False, "statsInit": True, "parallel": 3}, open(os.path.join(root, "data", "settings.json"), "w"))
env = dict(os.environ, LOCALAPPDATA=root + r"\local", APPDATA=root + r"\roaming", USERPROFILE=root + r"\home", ORBEK_DATA=root + r"\data", ORBEK_PORT=str(port), ORBEK_KEY=key, ORBEK_NO_WINDOW="1", ORBEK_BROWSER=os.path.join(os.environ["SystemRoot"], "System32", "where.exe"))
def ask(method, path, body=None):
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    c.request(method, path, body and json.dumps(body), {"X-Orbek-Key": key}); r = c.getresponse(); b = r.read(); c.close()
    assert r.status == 200, (path, r.status, b[:200]); return b
def state(want, tries=150):
    for _ in range(tries):
        try:
            s = json.loads(ask("GET", "/api/state"))
            if s["version"] == want: return s
        except OSError: pass
        time.sleep(.1)
    raise SystemExit(f"version {want} did not start")
quest = {"id": "1", "name": "Q", "game": "G", "task": "WATCH_VIDEO", "target": 900, "rewards": [{"type": 4, "orbs": 700}], "auto": True}
if old:
    before = subprocess.run(["powershell", "-NoProfile", "-Command", f"(Get-Item '{old}').Length"], capture_output=True, text=True).stdout.strip()
    shutil.copy(old, mine); p = subprocess.Popen([mine, "--tray"], env=env)
    for _ in range(150):
        try: was = json.loads(ask("GET", "/api/state"))["version"]; break
        except OSError: time.sleep(.1)
    # what the updater does: the running file is renamed, the new one put in its place and started, the old one ends
    os.rename(mine, mine + ".old"); shutil.copy(exe, mine)
    n = subprocess.Popen([mine, "--tray", "--updated"], env=dict(env, ORBEK_FROM=was, ORBEK_GEN="4")); time.sleep(.5); p.kill(); p = n
    s = state(version); assert s["update"]["from"] == was and s["update"]["doneAt"] and s["winGen"] == 4, s["update"]
    print("took over from", was, before, "bytes")
else:
    shutil.copy(exe, mine); p = subprocess.Popen([mine, "--tray"], env=env); s = state(version)
assert s["settings"]["parallel"] == 3 and not s["connected"], s["settings"]
page = ask("GET", "/panel?g=1").decode(); assert key in page and "__KEY__" not in page
r = json.loads(ask("POST", "/bridge/sync", {"user": {"id": "1", "name": "N"}, "quests": [quest], "loaded": True, "desktop": True, "plugin": s["pluginLatest"]})); assert r["parallel"] == 3, r
ask("POST", "/api/op", {"op": "settings", "patch": {"parallel": 5}})
s = state(version); assert s["connected"] and s["quests"][0]["orbs"] == 700 and s["settings"]["parallel"] == 5
assert subprocess.run([mine], env=env, timeout=15).returncode == 0, "a second start stays"
assert state(version)["winGen"] > s["winGen"], "a second start does not show the panel"
if old: time.sleep(3); assert not os.path.exists(mine + ".old"), "the old file stays"
ask("POST", "/api/op", {"op": "quit"}); assert p.wait(15) == 0, "quitting fails"
assert not os.path.exists(os.path.join(root, "data", "instance.json"))
shutil.rmtree(root, ignore_errors=True)
print("Orbek", version, "works,", len(data), "bytes")
