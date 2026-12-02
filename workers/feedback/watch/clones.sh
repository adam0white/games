# Sourced by check.sh, and by test/watch.test.mjs. Needs STATE, log() and tell(). Defines functions only.

# Each run's clone is a full copy of the repository. Remove it only when it holds no work that is nowhere
# else: uncommitted or untracked files, a stash, a linked worktree, or a commit missing from GitHub (on a
# branch or a detached HEAD). The fetch comes first because a remote-tracking ref outlives a branch deleted
# on GitHub. Any git command that fails keeps the clone: an unreadable repository is not an empty one.
# A commit reachable only from the reflog does not count: every rebase before a push leaves one.
finish_clone() {
  local run="$1" name out
  name="$(basename "$run")"
  [ -d "$run/.git" ] || { log "kept $name: not a clone"; return 0; }
  perl -e 'alarm 120; exec @ARGV' git -C "$run" fetch -q --prune origin 2>/dev/null || { log "kept $name: could not reach GitHub"; return 0; }
  for inspect in "status --porcelain" "stash list" "log --oneline --branches HEAD --not --remotes"; do
    # shellcheck disable=SC2086
    if ! out="$(git -C "$run" $inspect 2>/dev/null)"; then
      log "kept $name: git ${inspect%% *} failed"
      return 0
    fi
    if [ -n "$out" ]; then
      log "kept $name: it holds work that is not on GitHub"
      tell "kept-$name" "A notes run kept its clone $name: it holds work not on GitHub. See watch.log."
      return 0
    fi
  done
  if ! out="$(git -C "$run" worktree list --porcelain 2>/dev/null)"; then
    log "kept $name: git worktree failed"
    return 0
  fi
  if [ "$(printf '%s\n' "$out" | grep -c '^worktree ')" != 1 ]; then
    log "kept $name: it has a linked worktree"
    tell "kept-$name" "A notes run kept its clone $name: it has a linked worktree. See watch.log."
    return 0
  fi
  git -C "$run" fsmonitor--daemon stop >/dev/null 2>&1
  (cd "$STATE" && rm -rf "$run")
}

# Clones older than two days go through the same check, so a kept clone stays until its work is on GitHub.
# Only this watcher's own run directories (games-<time>) are touched.
sweep_work() {
  local run
  # The state path has a space in it ("Application Support"), so read whole lines.
  find "$STATE/work" -mindepth 1 -maxdepth 1 -type d -name 'games-*' -mtime +2 2>/dev/null | while IFS= read -r run; do
    finish_clone "$run" < /dev/null
  done
}

# Records a finished run. Only notes the result line names under "handled" are never started again; every
# other note of the batch (left open, or any result that cannot be read) counts as one failed try, so it is
# started again up to three times and then shown to a person.
settle_run() {
  local new="$1" result="$2" handled="" id
  case "$result" in
    "RESULT ok: handled "*) handled="$(printf '%s' "${result#RESULT ok: handled }" | sed 's/;.*//' | tr ',' ' ')" ;;
  esac
  for id in $new; do
    if printf ' %s ' $handled | grep -qF " $id "; then
      echo "$id" >> "$STATE/fired"
    else
      echo "$id" >> "$STATE/failed"
    fi
  done
}
