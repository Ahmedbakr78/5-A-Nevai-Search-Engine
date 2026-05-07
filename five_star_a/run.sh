#!/usr/bin/env bash
set -euo pipefail

# ═══════════════════════════════════════════
# 5*A App - Unified Run Script
# Usage: ./run.sh [start|stop|restart|status]
# ═══════════════════════════════════════════

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
SEARCH_DIR="$ROOT_DIR/../5A_Search"
VENV_DIR="$BACKEND_DIR/.venv"
LOG_DIR="$ROOT_DIR/.run_logs"
PID_DIR="$ROOT_DIR/.run_pids"

BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-2000}"
SEARCH_PORT="${SEARCH_PORT:-5173}"
SKIP_INSTALL="${SKIP_INSTALL:-0}"
SKIP_TESTS="${SKIP_TESTS:-0}"
SKIP_SEARCH="${SKIP_SEARCH:-0}"

RUNTIME_DATABASE_URL="${DATABASE_URL_OVERRIDE:-}"

BACKEND_PID=""
FRONTEND_PID=""
SEARCH_PID=""

mkdir -p "$LOG_DIR" "$PID_DIR"

# ═══════════════════════════════════════════
# Helper Functions
# ═══════════════════════════════════════════

show_usage() {
  cat <<EOF
5*A Application Manager

Usage: $0 <command>

Commands:
  start          Start backend, frontend, and search engine
  stop           Stop all running servers
  restart        Restart all servers
  status         Show running processes

Environment Variables:
  BACKEND_PORT        Backend port (default: 8000)
  FRONTEND_PORT       Frontend port (default: 2000)
  SEARCH_PORT         Search port (default: 5173)
  SKIP_INSTALL        Skip pip install (set to 1)
  SKIP_TESTS          Skip tests (set to 1)
  SKIP_SEARCH         Skip search engine (set to 1)
  DATABASE_URL_OVERRIDE  Custom database URL

Examples:
  $0 start
  $0 stop
  SKIP_SEARCH=1 $0 start
EOF
}

is_running() {
  local pid_file="$1"
  if [[ -f "$pid_file" ]]; then
    local pid
    pid=$(cat "$pid_file" 2>/dev/null || true)
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
  fi
  return 1
}

stop_if_running() {
  local pid="$1"
  if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || true
    sleep 1
  fi
}

clear_stale_instances() {
  if [[ -f "$PID_DIR/backend.pid" ]]; then
    stop_if_running "$(cat "$PID_DIR/backend.pid" 2>/dev/null || true)"
    rm -f "$PID_DIR/backend.pid"
  fi

  if [[ -f "$PID_DIR/frontend.pid" ]]; then
    stop_if_running "$(cat "$PID_DIR/frontend.pid" 2>/dev/null || true)"
    rm -f "$PID_DIR/frontend.pid"
  fi

  pkill -f "uvicorn app.main:app --host 0.0.0.0 --port $BACKEND_PORT" >/dev/null 2>&1 || true
  pkill -f "python3 -m http.server $FRONTEND_PORT" >/dev/null 2>&1 || true
}

cleanup() {
  set +e
  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" 2>/dev/null
  fi

  if [[ -n "$FRONTEND_PID" ]] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    kill "$FRONTEND_PID" 2>/dev/null
  fi

  if [[ -n "$SEARCH_PID" ]] && kill -0 "$SEARCH_PID" 2>/dev/null; then
    kill "$SEARCH_PID" 2>/dev/null
  fi
}

trap cleanup EXIT INT TERM

# ═══════════════════════════════════════════
# Commands
# ═══════════════════════════════════════════

do_start() {
  clear_stale_instances

  echo "==> Preparing backend environment"
  if [[ ! -d "$VENV_DIR" ]]; then
    echo "    Creating virtual environment..."
    python3 -m venv "$VENV_DIR"
  fi

  if [[ ! -f "$BACKEND_DIR/.env" && -f "$BACKEND_DIR/.env.example" ]]; then
    cp "$BACKEND_DIR/.env.example" "$BACKEND_DIR/.env"
  fi

  if [[ "$SKIP_INSTALL" != "1" ]]; then
    echo "    Installing dependencies..."
    "$VENV_DIR/bin/pip" install -r "$BACKEND_DIR/requirements.txt" --quiet 2>&1 | grep -v "WARNING\|already satisfied" || true
  fi

  if [[ -z "$RUNTIME_DATABASE_URL" ]]; then
    if timeout 1 bash -c "</dev/tcp/127.0.0.1/5432" >/dev/null 2>&1; then
      RUNTIME_DATABASE_URL="postgresql://user:password@localhost:5432/five_star_a"
    else
      RUNTIME_DATABASE_URL="sqlite:///./five_star_a.db"
      echo "    PostgreSQL not reachable, using SQLite fallback"
    fi
  fi

  export DATABASE_URL="$RUNTIME_DATABASE_URL"

  if [[ "$SKIP_TESTS" != "1" ]]; then
    echo "==> Running backend tests (SKIP_TESTS=1 to skip)"
    (cd "$BACKEND_DIR" && "$VENV_DIR/bin/pytest" -q --tb=line 2>&1 | tail -10)
  else
    echo "    Tests skipped (SKIP_TESTS=1)"
  fi

  echo
  echo "==> Starting backend server on port $BACKEND_PORT"
  (
    cd "$BACKEND_DIR"
    exec "$VENV_DIR/bin/uvicorn" app.main:app --host 0.0.0.0 --port "$BACKEND_PORT"
  ) >"$LOG_DIR/backend.log" 2>&1 &
  BACKEND_PID="$!"
  echo "$BACKEND_PID" >"$PID_DIR/backend.pid"

  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    echo "[ERROR] Backend process exited immediately. Check logs:"
    tail -n 80 "$LOG_DIR/backend.log" || true
    exit 1
  fi

  echo "    Waiting for backend health..."
  backend_ready=0
  for i in $(seq 1 45); do
    if curl -fsS "http://127.0.0.1:$BACKEND_PORT/health" >/dev/null 2>&1; then
      backend_ready=1
      break
    fi
    if (( i % 10 == 0 )); then
      echo "    ... still waiting ($i/45)"
    fi
    sleep 1
  done

  if [[ "$backend_ready" != "1" ]]; then
    echo "[ERROR] Backend failed health check. Check logs:"
    tail -n 80 "$LOG_DIR/backend.log" || true
    exit 1
  fi

  echo "[OK] Backend started (PID: $BACKEND_PID)"

  echo "==> Starting frontend server on port $FRONTEND_PORT"
  (
    cd "$FRONTEND_DIR"
    exec python3 -m http.server "$FRONTEND_PORT"
  ) >"$LOG_DIR/frontend.log" 2>&1 &
  FRONTEND_PID="$!"
  echo "$FRONTEND_PID" >"$PID_DIR/frontend.pid"

  if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
    echo "[ERROR] Frontend process exited immediately"
    exit 1
  fi

  sleep 2

  if [[ "$SKIP_SEARCH" != "1" && -d "$SEARCH_DIR" ]]; then
    echo "==> Starting search engine on port $SEARCH_PORT"
    (
      cd "$SEARCH_DIR"
      export PATH="./node_modules/.bin:$PATH"
      unset NODE_ENV
      exec npm run dev 2>&1
    ) >"$LOG_DIR/search.log" 2>&1 &
    SEARCH_PID="$!"
    echo "$SEARCH_PID" >"$PID_DIR/search.pid"

    if ! kill -0 "$SEARCH_PID" 2>/dev/null; then
      echo "[WARN] Search process exited immediately"
    fi
  fi

  sleep 1

  echo
  echo "=========================================================="
  echo " 5*A Application Started Successfully"
  echo "=========================================================="
  echo
  echo "  5*A Frontend:  http://127.0.0.1:$FRONTEND_PORT/public/index.html"
  echo "  Backend:   http://127.0.0.1:$BACKEND_PORT"
  echo "  API Docs:  http://127.0.0.1:$BACKEND_PORT/docs"
  echo "  Health:    http://127.0.0.1:$BACKEND_PORT/health"
  if [[ "$SKIP_SEARCH" != "1" && -d "$SEARCH_DIR" ]]; then
    echo "  Search:    http://127.0.0.1:$SEARCH_PORT"
  fi
  echo
  echo "  Default Admin:"
  echo "     Email: admin@5stara.com"
  echo "     Password: admin12345"
  echo
  echo "=========================================================="
  echo
  echo "  Press Ctrl+C to stop all servers"
  echo "  Or run: ./run.sh stop"
  echo "=========================================================="
  echo

  if [[ -n "$SEARCH_PID" ]]; then
    wait "$BACKEND_PID" "$FRONTEND_PID" "$SEARCH_PID"
  else
    wait "$BACKEND_PID" "$FRONTEND_PID"
  fi
}

do_stop() {
  echo "==> Stopping 5*A application..."

  local stopped=0

  if is_running "$PID_DIR/backend.pid"; then
    local pid
    pid=$(cat "$PID_DIR/backend.pid" 2>/dev/null || true)
    if [[ -n "$pid" ]]; then
      kill "$pid" 2>/dev/null || true
      echo "[OK] Backend stopped (PID: $pid)"
      stopped=1
    fi
    rm -f "$PID_DIR/backend.pid"
  fi

  if is_running "$PID_DIR/frontend.pid"; then
    local pid
    pid=$(cat "$PID_DIR/frontend.pid" 2>/dev/null || true)
    if [[ -n "$pid" ]]; then
      kill "$pid" 2>/dev/null || true
      echo "[OK] Frontend stopped (PID: $pid)"
      stopped=1
    fi
    rm -f "$PID_DIR/frontend.pid"
  fi

  if is_running "$PID_DIR/search.pid"; then
    local pid
    pid=$(cat "$PID_DIR/search.pid" 2>/dev/null || true)
    if [[ -n "$pid" ]]; then
      kill "$pid" 2>/dev/null || true
      echo "[OK] Search stopped (PID: $pid)"
      stopped=1
    fi
    rm -f "$PID_DIR/search.pid"
  fi

  # Kill any remaining processes
  pkill -f "uvicorn app.main:app --host 0.0.0.0 --port $BACKEND_PORT" >/dev/null 2>&1 || true
  pkill -f "python3 -m http.server $FRONTEND_PORT" >/dev/null 2>&1 || true
  pkill -f "vite" >/dev/null 2>&1 || true

  if [[ "$stopped" -eq 0 ]]; then
    echo "[INFO]  No running processes found"
  else
    echo "[OK] Application stopped"
  fi
}

do_status() {
  echo "═══════════════════════════════════════════"
  echo " 5*A Application Status"
  echo "═══════════════════════════════════════════"

  if is_running "$PID_DIR/backend.pid"; then
    local pid
    pid=$(cat "$PID_DIR/backend.pid" 2>/dev/null || true)
    echo "[OK] Backend:  Running (PID: $pid, Port: $BACKEND_PORT)"
    echo "   URL:    http://127.0.0.1:$BACKEND_PORT"
    echo "   Health: http://127.0.0.1:$BACKEND_PORT/health"
    
    # Check health endpoint
    local health_response
    health_response=$(curl -s "http://127.0.0.1:$BACKEND_PORT/health" 2>/dev/null || echo '{"status":"error"}')
    local health_status
    health_status=$(echo "$health_response" | grep -o '"status":"[^"]*"' | cut -d'"' -f4)
    
    if [[ "$health_status" == "ok" ]]; then
      echo "   Status: [OK] Healthy - $health_response"
    else
      echo "   Status: [ERROR] Unhealthy - $health_response"
    fi
  else
    echo "[ERROR] Backend:  Stopped"
    echo "   Status: Not running"
  fi

  echo

  if is_running "$PID_DIR/frontend.pid"; then
    local pid
    pid=$(cat "$PID_DIR/frontend.pid" 2>/dev/null || true)
    echo "[OK] Frontend: Running (PID: $pid, Port: $FRONTEND_PORT)"
    echo "   URL:    http://127.0.0.1:$FRONTEND_PORT/public/index.html"
    
    # Check if frontend is accessible
    if curl -fsS "http://127.0.0.1:$FRONTEND_PORT/public/index.html" >/dev/null 2>&1; then
      echo "   Status: [OK] Accessible"
    else
      echo "   Status: [WARN]  Not responding"
    fi
  else
    echo "[ERROR] Frontend: Stopped"
    echo "   Status: Not running"
  fi

  echo

  if is_running "$PID_DIR/search.pid"; then
    local pid
    pid=$(cat "$PID_DIR/search.pid" 2>/dev/null || true)
    echo "[OK] Search: Running (PID: $pid, Port: $SEARCH_PORT)"
    echo "   URL:    http://127.0.0.1:$SEARCH_PORT"
    if curl -fsS "http://127.0.0.1:$SEARCH_PORT" >/dev/null 2>&1; then
      echo "   Status: [OK] Accessible"
    else
      echo "   Status: [WARN] Not responding"
    fi
  else
    echo "[INFO] Search: Stopped (use SKIP_SEARCH=0 to enable)"
  fi

  echo
  echo "Logs: $LOG_DIR"
  echo "=========================================================="
}

# ═══════════════════════════════════════════
# Main
# ═══════════════════════════════════════════

case "${1:-start}" in
  start)
    do_start
    ;;
  stop)
    do_stop
    ;;
  restart)
    do_stop
    sleep 2
    do_start
    ;;
  status)
    do_status
    ;;
  -h|--help|help)
    show_usage
    ;;
  *)
    echo "[ERROR] Unknown command: $1"
    echo
    show_usage
    exit 1
    ;;
esac
