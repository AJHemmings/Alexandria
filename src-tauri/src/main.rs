// No console window on Windows in any build. It used to be release-only, so every debug (dev) build, and the dev
// installer given to testers, opened a cmd box on each launch. Debug output still goes to the app's own log files.
#![windows_subsystem = "windows"]

fn main() {
  app_lib::run();
}
