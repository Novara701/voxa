// Voxa desktop launcher. Serve only the adjacent app files on loopback.
package main

import (
	"fmt"
	"log"
	"mime"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"time"
)

func main() {
	exe, err := os.Executable()
	if err != nil {
		log.Fatal(err)
	}
	dir := filepath.Join(filepath.Dir(exe), "app")
	if _, err := os.Stat(filepath.Join(dir, "index.html")); err != nil {
		log.Fatal("Extract the entire Voxa folder before starting the launcher.")
	}
	addr := "127.0.0.1:43873"
	origin := "http://" + addr
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		log.Fatal("Could not use " + addr + ". Check whether Voxa is already open.")
	}
	mime.AddExtensionType(".js", "text/javascript")
	mime.AddExtensionType(".wasm", "application/wasm")
	mime.AddExtensionType(".webmanifest", "application/manifest+json")
	mime.AddExtensionType(".voxa", "application/octet-stream")
	files := http.FileServer(http.Dir(dir))
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != addr || (r.Header.Get("Origin") != "" && r.Header.Get("Origin") != origin) || (r.Method != "GET" && r.Method != "HEAD") {
			http.Error(w, "Local access only", 403)
			return
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Cache-Control", "no-cache")
		if r.URL.Path == "/index.html" {
			r.URL.Path = "/"
		}
		files.ServeHTTP(w, r)
	})
	fmt.Println("Voxa is running at", origin, "\nKeep this window open. Press Ctrl+C to stop.")
	if os.Getenv("VOXA_NO_OPEN") == "" {
		switch runtime.GOOS {
		case "windows":
			exec.Command("rundll32", "url.dll,FileProtocolHandler", origin).Start()
		case "darwin":
			exec.Command("open", origin).Start()
		default:
			exec.Command("xdg-open", origin).Start()
		}
	}
	s := http.Server{Handler: handler, ReadHeaderTimeout: 5 * time.Second}
	log.Fatal(s.Serve(ln))
}
