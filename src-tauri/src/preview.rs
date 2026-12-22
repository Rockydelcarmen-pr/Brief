//! Running a site's own dev server so Brief can show the real site next to the cards (decision 0005).
//!
//! Brief can run exactly one thing: `npm run dev`, inside a project folder you've opened (it must be in
//! the file scope and have a brief/project.json). Nothing else can be passed in. Servers Brief started are
//! stopped when you press Stop or close Brief. The readiness check only ever connects to this computer.

use std::collections::HashMap;
use std::net::{TcpStream, ToSocketAddrs};
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Project folder → process id of the dev server Brief started there.
#[derive(Default)]
pub struct Previews(pub Mutex<HashMap<String, u32>>);

pub fn looks_like_project(root: &Path) -> bool {
    root.join("package.json").is_file() && root.join("brief").join("project.json").is_file()
}

pub fn start(root: &Path) -> std::io::Result<u32> {
    let mut cmd = if cfg!(windows) {
        let mut c = Command::new("cmd");
        c.args(["/C", "npm", "run", "dev"]);
        c
    } else {
        let mut c = Command::new("npm");
        c.args(["run", "dev"]);
        c
    };
    cmd.current_dir(root).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    Ok(cmd.spawn()?.id())
}

/// Stops the server and everything it started (npm starts node, which may start more).
pub fn stop(pid: u32) {
    #[cfg(windows)]
    {
        let _ = Command::new("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(CREATE_NO_WINDOW)
            .status();
    }
    #[cfg(not(windows))]
    {
        let _ = Command::new("kill").arg(pid.to_string()).status();
    }
}

/// "http://localhost:4321/es/" → ("localhost", 4321), only for this computer's own addresses.
pub fn local_host_port(url: &str) -> Option<(String, u16)> {
    let rest = url.strip_prefix("http://")?;
    let authority = rest.split(['/', '?', '#']).next()?;
    let (host, port) = authority.rsplit_once(':')?;
    let port: u16 = port.parse().ok()?;
    matches!(host, "localhost" | "127.0.0.1" | "[::1]").then(|| (host.trim_matches(['[', ']']).to_string(), port))
}

/// Is something answering at that address? (Tries IPv4 and IPv6: dev servers may listen on either.)
pub fn is_up(url: &str) -> bool {
    let Some((host, port)) = local_host_port(url) else { return false };
    let Ok(addrs) = (host.as_str(), port).to_socket_addrs() else { return false };
    addrs.into_iter().any(|a| TcpStream::connect_timeout(&a, Duration::from_millis(300)).is_ok())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_local_addresses_are_checked() {
        assert_eq!(local_host_port("http://localhost:4321/es/policy"), Some(("localhost".into(), 4321)));
        assert_eq!(local_host_port("http://127.0.0.1:5173/?lang=es#guess"), Some(("127.0.0.1".into(), 5173)));
        assert_eq!(local_host_port("http://[::1]:5173/"), Some(("::1".into(), 5173)));
        assert_eq!(local_host_port("http://example.com:80/"), None);
        assert_eq!(local_host_port("https://localhost:4321/"), None);
        assert_eq!(local_host_port("http://localhost/"), None);
    }

    #[test]
    fn a_closed_port_is_not_up() {
        // Port 1 is never a dev server.
        assert!(!is_up("http://127.0.0.1:1/"));
    }
}
