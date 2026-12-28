// Server-only: the global demo section switches in data/demo-access.json. Missing file = DEFAULT_DEMO_ACCESS.
import { DEMO_ACCESS_FILE } from "./apiPaths";
import { readJson, writeJsonAtomic } from "./atomicJson";
import { DEFAULT_DEMO_ACCESS, validateDemoAccess, type DemoAccessConfig, type DemoSection } from "./demoAccess";

// Corrupt or invalid file throws (StateFileError from readJson, DemoAccessError from validation).
export function loadDemoAccess(file: string = DEMO_ACCESS_FILE): DemoAccessConfig {
  const raw = readJson<unknown>(file);
  return raw === null ? DEFAULT_DEMO_ACCESS : validateDemoAccess(raw);
}

// Guard use: an unreadable file closes every demo section (fail closed) rather than opening them.
export function demoSectionOpen(section: DemoSection, file: string = DEMO_ACCESS_FILE): boolean {
  try {
    return loadDemoAccess(file).sections[section] === true;
  } catch {
    return false;
  }
}

// The items ticked for one section. Unreadable file = no items (fail closed).
export function demoItemsFor(section: DemoSection, file: string = DEMO_ACCESS_FILE): string[] {
  try {
    return loadDemoAccess(file).items[section];
  } catch {
    return [];
  }
}

// Whether one item inside a section is ticked for demo visitors. Unreadable file = not shown (fail closed).
export function demoItemShown(section: DemoSection, item: string, file: string = DEMO_ACCESS_FILE): boolean {
  return demoItemsFor(section, file).includes(item);
}

// The caller has validated the object with validateDemoAccess.
export function storeDemoAccess(config: DemoAccessConfig, file: string = DEMO_ACCESS_FILE): void {
  writeJsonAtomic(file, config);
}
