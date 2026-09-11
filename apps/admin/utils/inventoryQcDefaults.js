/**
 * Starter quality checklist for a refurbished laptop. Loaded on demand from the QC
 * master screen; everything here can be edited, retired, or added to afterwards.
 *
 * Mandatory points are the ones that decide whether a machine can honestly be listed
 * for sale, so they are kept to what a buyer would immediately notice or complain about.
 */
export const INVENTORY_DEFAULT_QC_POINTS = [
  // Physical & Body
  { section: "Physical & Body", title: "Body condition - dents, cracks, deep scratches", isMandatory: true },
  { section: "Physical & Body", title: "Hinges tight and screen aligned", isMandatory: true },
  { section: "Physical & Body", title: "All screws and bottom panel intact", isMandatory: false },
  { section: "Physical & Body", title: "Palmrest and touchpad surface clean", isMandatory: false },

  // Display
  { section: "Display", title: "No dead pixels, spots or bleeding", isMandatory: true },
  { section: "Display", title: "Brightness levels adjust correctly", isMandatory: false },
  { section: "Display", title: "No flickering at any angle", isMandatory: true },
  { section: "Display", title: "Webcam captures video", isMandatory: false },

  // Keyboard & Trackpad
  { section: "Keyboard & Trackpad", title: "All keys register", isMandatory: true },
  { section: "Keyboard & Trackpad", title: "Keyboard backlight working (if fitted)", isMandatory: false },
  { section: "Keyboard & Trackpad", title: "Trackpad movement and click buttons", isMandatory: true },

  // Power & Battery
  { section: "Power & Battery", title: "Charging works and charger holds", isMandatory: true },
  {
    section: "Power & Battery",
    title: "Battery health",
    isMandatory: true,
    expectsValue: true,
    valueLabel: "Health %",
    description: "Record the reported health percentage, not just pass or fail.",
  },
  {
    section: "Power & Battery",
    title: "Battery backup on light use",
    isMandatory: false,
    expectsValue: true,
    valueLabel: "Backup (minutes)",
  },

  // Performance
  { section: "Performance", title: "Boots to OS without errors", isMandatory: true },
  { section: "Performance", title: "RAM detected at the fitted size", isMandatory: true },
  { section: "Performance", title: "Storage detected and SMART health OK", isMandatory: true },
  { section: "Performance", title: "No overheating or throttling under load", isMandatory: false },
  { section: "Performance", title: "Fan noise within normal range", isMandatory: false },

  // Ports & Connectivity
  { section: "Ports & Connectivity", title: "All USB ports read a device", isMandatory: true },
  { section: "Ports & Connectivity", title: "HDMI / display output works", isMandatory: false },
  { section: "Ports & Connectivity", title: "Speakers and audio jack", isMandatory: true },
  { section: "Ports & Connectivity", title: "Wi-Fi connects and holds", isMandatory: true },
  { section: "Ports & Connectivity", title: "Bluetooth pairs", isMandatory: false },
  { section: "Ports & Connectivity", title: "LAN port works (if fitted)", isMandatory: false },
  { section: "Ports & Connectivity", title: "Card reader works (if fitted)", isMandatory: false },
];
