#!/bin/bash
# Marathon Project Initialization Script
# This script is generated during marathon initialization and run at the START of every session.
# Customize the sections below for your specific project.

set -e

echo "=== Marathon Session Bootstrap ==="
echo "Timestamp: $(date -u +"%Y-%m-%dT%H:%M:%SZ")"
echo ""

# ============================================================
# Section 1: Environment Check
# Verify that required tools and runtimes are available
# ============================================================
echo "--- Checking environment ---"

# Uncomment and customize for your project:
# command -v node >/dev/null 2>&1 || { echo "ERROR: node is required but not installed."; exit 1; }
# command -v python3 >/dev/null 2>&1 || { echo "ERROR: python3 is required but not installed."; exit 1; }
# command -v docker >/dev/null 2>&1 || { echo "ERROR: docker is required but not installed."; exit 1; }

echo "Environment OK"
echo ""

# ============================================================
# Section 2: Install Dependencies
# Only install if needed (check for lock file changes)
# ============================================================
echo "--- Checking dependencies ---"

# Node.js projects:
# if [ -f "package.json" ]; then
#   if [ ! -d "node_modules" ] || [ "package.json" -nt "node_modules" ]; then
#     echo "Installing npm dependencies..."
#     npm install
#   else
#     echo "Dependencies up to date"
#   fi
# fi

# Python projects:
# if [ -f "requirements.txt" ]; then
#   pip install -r requirements.txt -q
# fi

echo "Dependencies OK"
echo ""

# ============================================================
# Section 3: Start Development Server
# Start the dev server in the background if not already running
# ============================================================
echo "--- Starting development server ---"

# Node.js:
# if ! lsof -i :3000 >/dev/null 2>&1; then
#   npm run dev &
#   DEV_PID=$!
#   echo "Dev server started (PID: $DEV_PID)"
#   sleep 3  # Wait for server to be ready
# else
#   echo "Dev server already running on port 3000"
# fi

# Python:
# if ! lsof -i :8000 >/dev/null 2>&1; then
#   python3 manage.py runserver &
#   sleep 2
# fi

echo "Server OK"
echo ""

# ============================================================
# Section 4: Basic Health Check
# Verify the application is in a working state
# ============================================================
echo "--- Running health check ---"

# Web application:
# HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/ 2>/dev/null || echo "000")
# if [ "$HTTP_STATUS" = "200" ]; then
#   echo "Health check PASSED (HTTP $HTTP_STATUS)"
# else
#   echo "WARNING: Health check returned HTTP $HTTP_STATUS"
# fi

# Run tests:
# npm test --passWithNoTests 2>/dev/null && echo "Tests PASSED" || echo "WARNING: Some tests failed"

echo "Health check OK"
echo ""

# ============================================================
# Section 5: Status Report
# Print current marathon status for the agent
# ============================================================
echo "--- Marathon Status ---"

if [ -f "MARATHON-FEATURES.json" ]; then
  TOTAL=$(python3 -c "import json; d=json.load(open('MARATHON-FEATURES.json')); print(len(d['features']))" 2>/dev/null || echo "?")
  DONE=$(python3 -c "import json; d=json.load(open('MARATHON-FEATURES.json')); print(sum(1 for f in d['features'] if f['passes']))" 2>/dev/null || echo "?")
  BLOCKED=$(python3 -c "import json; d=json.load(open('MARATHON-FEATURES.json')); print(sum(1 for f in d['features'] if f.get('blocked')))" 2>/dev/null || echo "?")
  echo "Features: $DONE/$TOTAL complete ($BLOCKED blocked)"
else
  echo "WARNING: MARATHON-FEATURES.json not found"
fi

if [ -f "MARATHON-PROGRESS.json" ]; then
  echo "Progress file: present"
else
  echo "WARNING: MARATHON-PROGRESS.json not found"
fi

echo ""
echo "=== Bootstrap Complete ==="
