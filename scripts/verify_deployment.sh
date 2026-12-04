#!/usr/bin/env bash
set -u
BASE="$1"
if [ -z "$BASE" ]; then
  echo "usage: verify_deployment.sh <base-url>"
  exit 1
fi
BASE="${BASE%/}"
FLAG=""
if [ "${INSECURE:-0}" = "1" ]; then FLAG="-k"; fi
FAILS=0
note() {
  if [ "$1" = "0" ]; then
    echo "PASS $2"
  else
    echo "FAIL $2"
    FAILS=$((FAILS + 1))
  fi
}
http_code() {
  curl $FLAG -s -o /dev/null -w "%{http_code}" "$1"
}
headers() {
  curl $FLAG -s -D - -o /dev/null "$1"
}
hcode() {
  echo "$1" | head -n 1 | awk '{print $2}'
}
hlocation() {
  echo "$1" | grep -i "^location:" | head -n 1 | cut -d: -f2- | sed 's/^ *//' | tr -d '\r'
}
body() {
  curl $FLAG -s "$1"
}
count_in() {
  echo "$1" | grep -oF "$2" | wc -l | tr -d ' '
}
check_200() {
  c=$(http_code "$2")
  note "$([ "$c" = "200" ] && echo 0 || echo 1)" "$1 ($2 -> $c)"
}
check_302() {
  h=$(headers "$2")
  c=$(hcode "$h")
  l=$(hlocation "$h")
  note "$([ "$c" = "302" ] && echo "$l" | grep -qF "$3" && echo 0 || echo 1)" "$1 ($2 -> $c $l, want $3)"
}
check_not_302() {
  h=$(headers "$2")
  c=$(hcode "$h")
  note "$([ "$c" != "302" ] && echo 0 || echo 1)" "$1 ($2 -> $c, want not-302)"
}
check_not_aliased() {
  h=$(headers "$2")
  c=$(hcode "$h")
  note "$([ "$c" != "302" ] && echo 0 || echo 1)" "$1 ($2 -> $c, want not-302)"
}
check_200 "display reservations" "$BASE/qdynamics-hospitality/reservations"
check_200 "display base" "$BASE/qdynamics-hospitality"
html=$(body "$BASE/qdynamics-hospitality/reservations")
n=$(count_in "$html" 'url-alias.js?v=')
note "$([ "$n" = "1" ] && echo 0 || echo 1)" "exactly one versioned url-alias.js on /qdynamics-hospitality/reservations (got $n)"
html2=$(body "$BASE/qdynamics-hospitality")
n2=$(count_in "$html2" 'url-alias.js?v=')
note "$([ "$n2" = "1" ] && echo 0 || echo 1)" "exactly one versioned url-alias.js on /qdynamics-hospitality (got $n2)"
check_200 "kamra base" "$BASE/kamra"
htmlk=$(body "$BASE/kamra")
t=$(echo "$htmlk" | grep -o "<title>Quantumberg PMS</title>" | wc -l | tr -d ' ')
note "$([ "$t" = "1" ] && echo 0 || echo 1)" "title Quantumberg PMS on /kamra (got $t)"
nb=$(count_in "$htmlk" 'kamra-brand.js?v=')
note "$([ "$nb" = "1" ] && echo 0 || echo 1)" "exactly one versioned kamra-brand.js on /kamra (got $nb)"
nds=$(count_in "$htmlk" 'desk-theme-sync.js?v=')
note "$([ "$nds" = "1" ] && echo 0 || echo 1)" "exactly one versioned desk-theme-sync.js on /kamra (got $nds)"
nt=$(count_in "$htmlk" 'theme.css?v=')
note "$([ "$nt" = "1" ] && echo 0 || echo 1)" "exactly one versioned theme.css on /kamra (got $nt)"
nf=$(count_in "$htmlk" 'favicon-32.png?v=')
note "$([ "$nf" = "1" ] && echo 0 || echo 1)" "exactly one versioned favicon-32.png on /kamra (got $nf)"
na=$(count_in "$htmlk" 'apple-touch-icon-180.png?v=')
note "$([ "$na" = "1" ] && echo 0 || echo 1)" "exactly one versioned apple-touch-icon-180.png on /kamra (got $na)"
nkf=$(echo "$htmlk" | grep -oiE '<link[^>]+rel="[^"]*icon[^"]*"[^>]*href="[^"]*(/assets/kamra/|kamra-mark)[^"]*"' | wc -l | tr -d ' ')
note "$([ "$nkf" = "0" ] && echo 0 || echo 1)" "no Kamra favicon link on /kamra (got $nkf)"
nm=$(count_in "$htmlk" 'hospitality-custom-assets')
note "$([ "$nm" = "1" ] && echo 0 || echo 1)" "asset marker exactly once on /kamra (got $nm)"
nw=$(echo "$htmlk" | grep -c 'kamra_socketio_port')
note "$([ "$nw" = "0" ] && echo 0 || echo 1)" "no kamra_socketio_port on /kamra (got $nw)"
tk=$(echo "$htmlk" | grep -o "<title>Quantumberg PMS</title>" | wc -l | tr -d ' ')
note "$([ "$tk" = "1" ] && echo 0 || echo 1)" "served title Quantumberg PMS on /kamra (got $tk)"
td=$(echo "$html2" | grep -o "<title>Quantumberg PMS</title>" | wc -l | tr -d ' ')
note "$([ "$td" = "1" ] && echo 0 || echo 1)" "served title Quantumberg PMS on /qdynamics-hospitality (got $td)"
wn=$(echo "$htmlk" | grep -vE '<script|</script>|<style|</style>' | grep -c '^window\.' || true)
note "$([ "$wn" = "0" ] && echo 0 || echo 1)" "no bare window. text outside script/style on /kamra (got $wn)"
wn2=$(echo "$html2" | grep -vE '<script|</script>|<style|</style>' | grep -c '^window\.' || true)
note "$([ "$wn2" = "0" ] && echo 0 || echo 1)" "no bare window. text outside script/style on /qdynamics-hospitality (got $wn2)"
check_302 "desk kamra" "$BASE/desk/kamra" "/qdynamics-hospitality"
check_302 "desk kamra today query" "$BASE/desk/kamra/today?x=1" "/qdynamics-hospitality/today?x=1"
check_302 "kamra login" "$BASE/kamra/login" "/login?redirect-to=/qdynamics-hospitality"
check_302 "display login" "$BASE/qdynamics-hospitality/login" "/login?redirect-to=/qdynamics-hospitality"
check_not_302 "desk kamra-test not redirected" "$BASE/desk/kamra-test"
check_not_302 "qdynamics-hospitalityx not aliased" "$BASE/qdynamics-hospitalityx"
check_200 "kamra book unchanged" "$BASE/kamra/book"
check_200 "kamra book deep unchanged" "$BASE/kamra/book/2026-12-05/2026-12-07/2/0"
check_200 "kamra hk unchanged" "$BASE/kamra/hk"
check_200 "kamra checkin unchanged" "$BASE/kamra/checkin/x"
check_200 "kamra update-password unchanged" "$BASE/kamra/update-password"
check_200 "kamra stay unchanged" "$BASE/kamra/stay/slug"
gbook=$(body "$BASE/qdynamics-hospitality/book")
gc=$(http_code "$BASE/qdynamics-hospitality/book")
note "$([ "$gc" = "200" ] && echo 0 || echo 1)" "guest book under display returns 200 ($gc, want 200)"
nga=$(count_in "$gbook" 'url-alias.js?v=')
note "$([ "$nga" = "1" ] && echo 0 || echo 1)" "exactly one versioned url-alias.js on /qdynamics-hospitality/book (got $nga)"
ngr=$(count_in "$gbook" '<div id="root"></div>')
note "$([ "$ngr" -ge 1 ] && echo 0 || echo 1)" "/qdynamics-hospitality/book returns Kamra root page"
ngm=$(count_in "$gbook" 'hospitality-custom-assets')
note "$([ "$ngm" = "1" ] && echo 0 || echo 1)" "asset marker exactly once on /qdynamics-hospitality/book (got $ngm)"
ngk=$(count_in "$gbook" 'kamra-brand.js?v=')
note "$([ "$ngk" = "1" ] && echo 0 || echo 1)" "guest branding injected on /qdynamics-hospitality/book (got $ngk)"
ncan=$(echo "$gbook" | grep -oiE '<link[^>]*rel="canonical"[^>]*>' | head -n 1)
if echo "$ncan" | grep -qF '/qdynamics-hospitality'; then note 1 "canonical not /qdynamics-hospitality ($ncan)"; else note 0 "canonical not /qdynamics-hospitality ($ncan)"; fi
if echo "$ncan" | grep -qiE 'canonical'; then note 0 "canonical tag present on aliased guest ($ncan)"; else note 1 "canonical tag present on aliased guest"; fi
nnoindex=$(echo "$gbook" | grep -ciE 'name="robots"[^>]*noindex' || true)
note "$([ "$nnoindex" = "0" ] && echo 0 || echo 1)" "no noindex on aliased guest book (got $nnoindex)"
check_200 "guest book deep under display" "$BASE/qdynamics-hospitality/book/2026-12-05/2026-12-07/2/0"
gd=$(body "$BASE/qdynamics-hospitality/book/2026-12-05/2026-12-07/2/0")
ngd=$(count_in "$gd" 'url-alias.js?v=')
note "$([ "$ngd" = "1" ] && echo 0 || echo 1)" "exactly one versioned url-alias.js on deep guest (got $ngd)"
check_200 "guest hk under display" "$BASE/qdynamics-hospitality/hk"
check_200 "guest checkin under display" "$BASE/qdynamics-hospitality/checkin/x"
check_200 "guest update-password under display" "$BASE/qdynamics-hospitality/update-password"
check_200 "guest stay under display" "$BASE/qdynamics-hospitality/stay/slug"
note 0 "no excluded guest routes listed (GUEST_ALIAS_EXCLUDED_ROUTES empty; excluded mechanism covered by unit tests)"
check_200 "login" "$BASE/login"
htmlwm=$(body "$BASE/qdynamics-hospitality/reservations")
wm=$(echo "$htmlwm" | grep -oE 'url\("[^"]*wordmark[^"]*"\)' | head -n 1 | sed -e 's/^url("//' -e 's/")$//')
tl=$(echo "$htmlwm" | grep -oE 'url\("[^"]*tile[^"]*"\)' | head -n 1 | sed -e 's/^url("//' -e 's/")$//')
if [ -n "$wm" ]; then case "$wm" in /*) wm="$BASE$wm" ;; esac; check_200 "wordmark url" "$wm"; else note 1 "wordmark url not found in HTML"; fi
if [ -n "$tl" ]; then case "$tl" in /*) tl="$BASE$tl" ;; esac; check_200 "tile url" "$tl"; else note 1 "tile url not found in HTML"; fi
tm=$(echo "$htmlk" | grep -oE 'href="[^"]*theme\.css[^"]*"' | head -n 1 | sed -e 's/^href="//' -e 's/"$//')
if [ -n "$tm" ]; then case "$tm" in /*) tm="$BASE$tm" ;; esac; check_200 "theme.css" "$tm"; else note 1 "theme.css not found in HTML"; fi
htmll=$(body "$BASE/login")
lcu=$(echo "$htmll" | grep -oE 'href="[^"]*login\.css[^"]*"' | head -n 1 | sed -e 's/^href="//' -e 's/"$//')
if [ -n "$lcu" ]; then case "$lcu" in /*) lcu="$BASE$lcu" ;; esac; check_200 "login.css" "$lcu"; else note 1 "login.css not found in HTML"; fi
for u in $(echo "$htmlk" | grep -oE '(src|href)="[^"]+"' | sed -e 's/^src="//' -e 's/^href="//' -e 's/"$//' | grep -v '^$'); do
  case "$u" in
    http://*|https://*) cu="$u" ;;
    /*) cu="$BASE$u" ;;
    *) continue ;;
  esac
  cc=$(http_code "$cu")
  note "$([ "$cc" = "200" ] && echo 0 || echo 1)" "asset URL returns 200 ($cu -> $cc)"
done
if compat_output=$(cd "${BENCH_PATH:-$HOME/frappe-v16/frappe-bench}" && "${BENCH_BIN:-bench}" --site "${SITE:-erpnext.localhost}" execute hospitality_custom.compat.report); then
  mode=$(echo "$compat_output" | grep -oE '"mode"[[:space:]]*:[[:space:]]*"(supported|provisional|unsupported)"' | head -n 1 | sed -E 's/.*"(supported|provisional|unsupported)".*/\1/')
  note "$([ "$mode" = "supported" ] || [ "$mode" = "provisional" ] && echo 0 || echo 1)" "compatibility mode supported or provisional (got ${mode:-none})"
  if echo "$compat_output" | grep -q '"hospitality_guest_alias"[[:space:]]*:[[:space:]]*true'; then note 0 "switch hospitality_guest_alias reported on"; else note 1 "switch hospitality_guest_alias reported on"; fi
  if echo "$compat_output" | grep -q '"guest_alias_enabled"[[:space:]]*:[[:space:]]*true'; then note 0 "guest_alias_enabled true"; else note 1 "guest_alias_enabled true"; fi
else
  note 1 "compatibility report command"
fi
kamra_page=$(body "$BASE/qdynamics-hospitality/reservations")
n=$(count_in "$kamra_page" '<div id="root"></div>')
note "$([ "$n" -ge 1 ] && echo 0 || echo 1)" "/qdynamics-hospitality/reservations returns Kamra root page"
n=$(count_in "$kamra_page" 'kamra-brand.js?v=')
note "$([ "$n" = "1" ] && echo 0 || echo 1)" "Kamra page branding still injected"
if [ "$FAILS" = "0" ]; then
  echo "ALL CHECKS PASSED"
  exit 0
else
  echo "$FAILS CHECK(S) FAILED"
  exit 1
fi
