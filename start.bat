@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo PureBeauty Studio をローカルサーバーで起動します...
echo ブラウザが開かない場合は http://localhost:8765 にアクセスしてください。
echo 終了するにはこのウィンドウを閉じてください。
start "" http://localhost:8765
where python >nul 2>nul
if %errorlevel%==0 (
  python -m http.server 8765 --bind 127.0.0.1
  goto :eof
)
where npx >nul 2>nul
if %errorlevel%==0 (
  npx --yes serve -l 8765 .
  goto :eof
)
echo Python または Node.js が見つかりませんでした。いずれかをインストールしてください。
pause
