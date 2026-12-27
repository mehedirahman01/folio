fn main() {
    // The window shows a page from 127.0.0.1, so each command has to be named here and allowed in capabilities/main.json.
    let commands = &["choose", "read", "save", "trial", "step", "finish", "secret", "echo"];
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(commands))).expect("build settings");
}
