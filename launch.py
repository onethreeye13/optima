"""Local launcher. Bind only to loopback and open the page after startup."""

import threading
import time
import webbrowser
from pathlib import Path
import uvicorn


def main():
    if not Path("frontend/dist/index.html").exists():
        raise SystemExit("Build the frontend before starting Optima.")
    server = uvicorn.Server(
        uvicorn.Config("backend.main:app", host="127.0.0.1", port=8000)
    )

    def open_page():
        for _ in range(150):
            if server.started:
                webbrowser.open("http://127.0.0.1:8000")
                return
            time.sleep(0.2)

    threading.Thread(target=open_page, daemon=True).start()
    server.run()


if __name__ == "__main__":
    main()
