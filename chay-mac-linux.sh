#!/bin/sh
cd "$(dirname "$0")" || exit 1
command -v python3 >/dev/null || { echo "Chưa có Python 3. Cài từ https://www.python.org/downloads/"; exit 1; }
echo "Web kích thích sóng não đang chạy tại http://localhost:8090 (Ctrl+C để tắt)"
(sleep 1; open http://localhost:8090 2>/dev/null || xdg-open http://localhost:8090 2>/dev/null) &
python3 -m http.server 8090 --bind 127.0.0.1
