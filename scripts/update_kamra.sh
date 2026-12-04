#!/usr/bin/env bash
set -u

dry_run=0
positional=0
bench_path="$HOME/frappe-v16/frappe-bench"
site="erpnext.localhost"
base_url=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --dry-run)
      dry_run=1
      ;;
    *)
      positional=$((positional + 1))
      case "$positional" in
        1) bench_path=$1 ;;
        2) site=$1 ;;
        3) base_url=$1 ;;
      esac
      ;;
  esac
  shift
done

bench_bin=${BENCH_BIN:-bench}
kamra_dir="$bench_path/apps/kamra"
hospitality_dir="$bench_path/apps/hospitality_custom"
patches_file="$kamra_dir/kamra/patches.txt"
work_dir="$HOME/hospitality-work"
patch_before="$work_dir/.update_kamra_patches_before.$$"

pass() { printf 'PASS %s\n' "$1"; }
fail() { printf 'FAIL %s\n' "$1"; exit 1; }
would() { printf 'PASS dry-run %s\n' "$1"; }

run_step() {
  label=$1
  shift
  if [ "$dry_run" = "1" ]; then
    would "$label"
    return
  fi
  if (cd "$bench_path" && "$@"); then
    pass "$label"
  else
    fail "$label"
  fi
}

kamra_version() {
  grep -E '^__version__[[:space:]]*=' "$kamra_dir/kamra/__init__.py" 2>/dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+([.+-][A-Za-z0-9.-]+)?' | head -n 1
}

print_newest_tags() {
  printf '%s\n' 'Newest release tags:'
  git -C "$kamra_dir" tag --sort=-v:refname | head
  git -C "$kamra_dir" tag --list 'v[0-9]*.[0-9]*.[0-9]*' --sort=-v:refname | head -n 10
}

if [ ! -d "$kamra_dir" ]; then fail "Kamra app not found: $kamra_dir"; fi
if [ ! -d "$hospitality_dir" ]; then fail "hospitality_custom app not found: $hospitality_dir"; fi
if [ ! -d "$bench_path" ]; then fail "bench path not found: $bench_path"; fi

if ! status=$(git -C "$kamra_dir" status --short 2>/dev/null); then
  fail "git status failed for $kamra_dir"
fi
tracked_modifications=""
while IFS= read -r line; do
  if [ -n "$line" ]; then
    case "$line" in
      '??'*) ;;
      *) tracked_modifications="$tracked_modifications$line
" ;;
    esac
  fi
done <<EOF
$status
EOF
if [ -n "$tracked_modifications" ]; then
  printf '%s\n' "$tracked_modifications"
  fail "Kamra has tracked modifications; only untracked files are allowed"
fi
pass "Kamra tracked working tree is clean (untracked files allowed)"

version=$(kamra_version)
printf 'Installed Kamra version: %s\n' "${version:-unknown}"
printf 'Kamra branch: %s\n' "$(git -C "$kamra_dir" branch --show-current 2>/dev/null || true)"
pass "version and branch printed"

if [ "$dry_run" = "1" ]; then
  would "$bench_bin --site $site backup (database only); print backup file names"
else
  run_step "$bench_bin --site $site backup (database only)" "$bench_bin" --site "$site" backup
fi

if [ "$dry_run" = "1" ]; then
  would "git -C apps/kamra fetch upstream --tags"
else
  run_step "git fetch upstream --tags" git -C "$kamra_dir" fetch upstream --tags
fi
print_newest_tags
printf 'Tag checkout would move to: '
git -C "$kamra_dir" describe --tags --match 'v[0-9]*' upstream/main 2>/dev/null || printf '(no matching release tag on upstream/main)'
printf '\n'
printf 'Tag checkout would move to (tag at upstream/main): '
git -C "$kamra_dir" tag --points-at upstream/main 2>/dev/null | head -n 1
printf '\n'

if [ "$dry_run" = "1" ]; then
  would "ask for confirmation; then git -C apps/kamra pull upstream main --ff-only"
else
  printf 'Pull upstream main with --ff-only? [y/N] '
  read -r reply || reply=""
  case "$reply" in
    y|Y|yes|YES|Yes) ;;
    *) fail "confirmation not given; no pull" ;;
  esac
  if [ -f "$patches_file" ]; then
    mkdir -p "$work_dir" || fail "cannot create $work_dir"
    cp "$patches_file" "$patch_before" || fail "cannot save patches.txt before pull"
  else
    patch_before="$patch_before.missing"
  fi
  if (cd "$kamra_dir" && git pull upstream main --ff-only); then
    pass "git pull upstream main --ff-only"
  else
    fail "git pull upstream main --ff-only"
  fi
fi

new_version=$(kamra_version)
printf 'Kamra version after update step: %s\n' "${new_version:-unknown}"

if [ "$dry_run" = "1" ]; then
  would "print migrate needed with exact bench --site $site migrate command if apps/kamra/kamra/patches.txt changes; otherwise no new patches"
else
  if [ -f "$patch_before" ]; then
    if [ ! -f "$patches_file" ] || ! cmp -s "$patch_before" "$patches_file"; then
      printf '%s\n' 'migrate needed'
      printf 'Exact command: bench --site %s migrate\n' "$site"
    else
      printf '%s\n' 'no new patches'
    fi
  else
    if [ ! -f "$patches_file" ]; then
      printf '%s\n' 'no new patches'
    else
      printf '%s\n' 'migrate needed'
      printf 'Exact command: bench --site %s migrate\n' "$site"
    fi
  fi
fi
rm -f "$patch_before" "$patch_before.missing" 2>/dev/null || true

printf '%s\n' 'Restart (not run): Ctrl+C then bench start, or production bench restart --web / bench restart --supervisor / bench restart --systemd as documented in DEPLOYMENT.md'

if [ "$dry_run" = "1" ]; then
  would "$bench_bin --site $site execute hospitality_custom.compat.report"
  if [ -n "$base_url" ]; then would "scripts/verify_deployment.sh $base_url"; fi
else
  run_step "hospitality compatibility report" "$bench_bin" --site "$site" execute hospitality_custom.compat.report
  if [ -n "$base_url" ]; then run_step "scripts/verify_deployment.sh" bash "$hospitality_dir/scripts/verify_deployment.sh" "$base_url"; fi
fi
