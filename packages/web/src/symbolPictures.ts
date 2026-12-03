/**
 * The pictures of the whiteboard's system symbols, such as a bucket for file
 * storage or a shipping container for a program in a container. Each picture is
 * the inside of an SVG drawn on a 64 by 64 grid, in flat colours with a lighter
 * and a darker shade of one colour for depth, in the family of the rail's
 * coloured symbols (`placeSymbols.tsx`). They hold no ids, gradients or masks,
 * so any number of them can sit on one page without one changing another, and
 * they are fixed text written here, never words from a person or an agent.
 *
 * Every colour is chosen to read on the dark board and on the white one.
 */

const C = {
  blue: "#4d9bff",
  blueDeep: "#2f74d9",
  blueLight: "#b8d6ff",
  green: "#2ecf9a",
  greenDeep: "#159d70",
  greenLight: "#a3f0d2",
  violet: "#a78bfa",
  violetDeep: "#7c55f0",
  violetLight: "#d8ccff",
  orange: "#ff8a3d",
  orangeDeep: "#df6419",
  orangeLight: "#ffc7a0",
  yellow: "#ffc23d",
  amber: "#f59a12",
  amberDeep: "#c97408",
  yellowLight: "#ffe39e",
  pink: "#ff5c8a",
  pinkDeep: "#dc3a6b",
  pinkLight: "#ffb3c8",
  cyan: "#2ec4e6",
  cyanDeep: "#1497b8",
  cyanLight: "#aeeaf7",
  red: "#ff5a4e",
  redDeep: "#d63a2f",
  redLight: "#ffc2bc",
  indigo: "#7c86ff",
  indigoDeep: "#5560e6",
  indigoLight: "#cdd1ff",
  lime: "#8fd14f",
  limeDeep: "#619f27",
  limeLight: "#d5f1b4",
  slate: "#677385",
  slateDeep: "#434c59",
  slateLight: "#c9d0d9",
  white: "#ffffff",
} as const;

/** A cylinder standing up, from y `top` to y `bottom`, with its lid drawn lighter. */
function cylinder(top: number, bottom: number, body: string, lid: string, bands: number[], band: string): string {
  const bandLines = bands.map((y) => `<path d="M10,${y} a22,7 0 0 0 44,0" fill="none" stroke="${band}" stroke-width="2.2"/>`).join("");
  return (
    `<path d="M10,${top} V${bottom} a22,7 0 0 0 44,0 V${top} Z" fill="${body}"/>` +
    bandLines +
    `<ellipse cx="32" cy="${top}" rx="22" ry="7" fill="${lid}"/>`
  );
}

export const SYMBOL_PICTURES = {
  // A database: a cylinder of stacked discs, with a light on each.
  database:
    cylinder(13, 50, C.blue, C.blueLight, [25, 37.5], C.blueDeep) +
    `<circle cx="17" cy="34.5" r="1.9" fill="${C.white}"/><circle cx="17" cy="47" r="1.9" fill="${C.white}"/>`,

  // A cache: a short cylinder with a lightning bolt, memory that answers fast.
  cache:
    cylinder(16, 46, C.red, C.redLight, [], C.redDeep) +
    `<path d="M35.5,24 L25,38.5 H32 L28.5,50 L40,34.5 H33 Z" fill="${C.white}" stroke="${C.white}" stroke-width="1.2" stroke-linejoin="round"/>`,

  // A bucket with a handle, wider at its open top, for file storage.
  bucket:
    `<path d="M12.5,23 C12.5,3 51.5,3 51.5,23" fill="none" stroke="${C.greenDeep}" stroke-width="3.2" stroke-linecap="round"/>` +
    `<path d="M8,23 L14.2,53.5 A17.8,5.4 0 0 0 49.8,53.5 L56,23 Z" fill="${C.green}"/>` +
    `<path d="M10.6,35.5 A21.6,5.8 0 0 0 53.4,35.5" fill="none" stroke="${C.greenDeep}" stroke-width="2.2"/>` +
    `<ellipse cx="32" cy="23" rx="24" ry="6.6" fill="${C.greenLight}"/>` +
    `<ellipse cx="32" cy="23.8" rx="19.6" ry="4.4" fill="${C.greenDeep}"/>` +
    `<circle cx="10.4" cy="24.2" r="2.4" fill="${C.greenDeep}"/><circle cx="53.6" cy="24.2" r="2.4" fill="${C.greenDeep}"/>`,

  // A data warehouse: a building with shelves of data.
  warehouse:
    `<path d="M6,26 L32,8 L58,26 Z" fill="${C.cyanDeep}" stroke="${C.cyanDeep}" stroke-width="3" stroke-linejoin="round"/>` +
    `<rect x="9" y="25" width="46" height="31" rx="2" fill="${C.cyan}"/>` +
    `<rect x="15" y="31" width="34" height="25" rx="1.5" fill="${C.cyanLight}"/>` +
    `<rect x="18" y="35" width="8" height="7" rx="1.2" fill="${C.cyanDeep}"/><rect x="28" y="35" width="8" height="7" rx="1.2" fill="${C.cyanDeep}"/><rect x="38" y="35" width="8" height="7" rx="1.2" fill="${C.cyanDeep}"/>` +
    `<rect x="18" y="45" width="8" height="7" rx="1.2" fill="${C.cyan}"/><rect x="28" y="45" width="8" height="7" rx="1.2" fill="${C.cyanDeep}"/><rect x="38" y="45" width="8" height="7" rx="1.2" fill="${C.cyan}"/>`,

  // A hard drive: a disk of storage kept for one program.
  disk:
    `<rect x="9" y="7" width="46" height="50" rx="5" fill="${C.slate}"/>` +
    `<circle cx="32" cy="27" r="14" fill="${C.slateLight}"/>` +
    `<circle cx="32" cy="27" r="3.6" fill="${C.slateDeep}"/>` +
    `<path d="M45,40 L35.5,29.5" stroke="${C.slateDeep}" stroke-width="3" stroke-linecap="round"/>` +
    `<rect x="14" y="47" width="22" height="4" rx="2" fill="${C.slateDeep}"/><circle cx="47" cy="49" r="2.4" fill="${C.green}"/>`,

  // A search index: a magnifying glass over lines of an index.
  search:
    `<rect x="6" y="9" width="36" height="44" rx="4" fill="${C.violetLight}"/>` +
    `<rect x="11" y="16" width="20" height="3.4" rx="1.7" fill="${C.violet}"/><rect x="11" y="24" width="26" height="3.4" rx="1.7" fill="${C.violet}"/><rect x="11" y="32" width="14" height="3.4" rx="1.7" fill="${C.violet}"/><rect x="11" y="40" width="18" height="3.4" rx="1.7" fill="${C.violet}"/>` +
    `<path d="M47,46 L56.5,55.5" stroke="${C.violetDeep}" stroke-width="6.5" stroke-linecap="round"/>` +
    `<circle cx="40" cy="38" r="12" fill="${C.violetDeep}"/><circle cx="40" cy="38" r="7.6" fill="${C.violetLight}"/>` +
    `<path d="M36,34.6 A5,5 0 0 1 41.5,33" fill="none" stroke="${C.white}" stroke-width="2.2" stroke-linecap="round"/>`,

  // A queue: a pipe holding messages that wait their turn.
  queue:
    `<rect x="3" y="18" width="58" height="28" rx="14" fill="${C.pinkLight}"/>` +
    `<rect x="9" y="24" width="11" height="16" rx="3" fill="${C.pink}"/><rect x="22.5" y="24" width="11" height="16" rx="3" fill="${C.pink}"/><rect x="36" y="24" width="11" height="16" rx="3" fill="${C.pinkDeep}"/>` +
    `<path d="M51,26.5 L56,32 L51,37.5" fill="none" stroke="${C.pinkDeep}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,

  // An event stream: news sent out to everyone who listens.
  events:
    `<path d="M18.5,18.5 A19,19 0 0 0 18.5,45.5 M45.5,18.5 A19,19 0 0 1 45.5,45.5" fill="none" stroke="${C.indigo}" stroke-width="4.4" stroke-linecap="round"/>` +
    `<path d="M10.5,10.5 A30,30 0 0 0 10.5,53.5 M53.5,10.5 A30,30 0 0 1 53.5,53.5" fill="none" stroke="${C.indigoLight}" stroke-width="4.4" stroke-linecap="round"/>` +
    `<circle cx="32" cy="32" r="8.5" fill="${C.indigoDeep}"/><circle cx="32" cy="32" r="3.2" fill="${C.white}"/>`,

  // A service run by someone else, reached over the internet.
  cloud:
    `<path d="M18,51 H47 A12.5,12.5 0 0 0 49.5,26.3 A17,17 0 0 0 17.4,22.8 A14,14 0 0 0 18,51 Z" fill="${C.cyanDeep}" transform="translate(0 3)"/>` +
    `<path d="M18,51 H47 A12.5,12.5 0 0 0 49.5,26.3 A17,17 0 0 0 17.4,22.8 A14,14 0 0 0 18,51 Z" fill="${C.cyan}"/>` +
    `<path d="M20.5,32.5 A8,8 0 0 1 27,26.3" fill="none" stroke="${C.white}" stroke-width="2.6" stroke-linecap="round" opacity="0.85"/>`,

  // A page with its corner folded over, and lines of writing.
  document:
    `<path d="M16,5 H39 L52,18 V55 A4,4 0 0 1 48,59 H16 A4,4 0 0 1 12,55 V9 A4,4 0 0 1 16,5 Z" fill="${C.indigo}"/>` +
    `<path d="M39,5 V14 A4,4 0 0 0 43,18 H52 Z" fill="${C.indigoLight}"/>` +
    `<rect x="19" y="22" width="13" height="3.4" rx="1.7" fill="${C.white}"/><rect x="19" y="30" width="26" height="3.4" rx="1.7" fill="${C.white}" opacity="0.85"/><rect x="19" y="38" width="26" height="3.4" rx="1.7" fill="${C.white}" opacity="0.85"/><rect x="19" y="46" width="17" height="3.4" rx="1.7" fill="${C.white}" opacity="0.85"/>`,

  // A person: a head and shoulders.
  person:
    `<circle cx="32" cy="20" r="12" fill="${C.orange}"/>` +
    `<path d="M9,58 C9,41 19,35 32,35 C45,35 55,41 55,58 Z" fill="${C.orangeDeep}"/>` +
    `<path d="M26.5,35.6 L32,42 L37.5,35.6" fill="none" stroke="${C.orangeLight}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,

  // A server: a rack of three machines, each with its lights and vents.
  server: [8, 25, 42]
    .map(
      (y) =>
        `<rect x="9" y="${y}" width="46" height="14" rx="3" fill="${C.slate}"/>` +
        `<circle cx="16" cy="${y + 7}" r="2.2" fill="${C.green}"/><circle cx="23" cy="${y + 7}" r="2.2" fill="${C.slateLight}"/>` +
        `<rect x="33" y="${y + 4}" width="16" height="2.2" rx="1.1" fill="${C.slateDeep}"/><rect x="33" y="${y + 7.8}" width="16" height="2.2" rx="1.1" fill="${C.slateDeep}"/>`,
    )
    .join(""),

  // A background worker: two gears turning through jobs.
  worker:
    `<path d="M24,10 h6 l1,5.2 a14,14 0 0 1 4.3,1.8 l4.4,-3 4.2,4.2 -3,4.4 a14,14 0 0 1 1.8,4.3 l5.2,1 v6 l-5.2,1 a14,14 0 0 1 -1.8,4.3 l3,4.4 -4.2,4.2 -4.4,-3 a14,14 0 0 1 -4.3,1.8 l-1,5.2 h-6 l-1,-5.2 a14,14 0 0 1 -4.3,-1.8 l-4.4,3 -4.2,-4.2 3,-4.4 a14,14 0 0 1 -1.8,-4.3 l-5.2,-1 v-6 l5.2,-1 a14,14 0 0 1 1.8,-4.3 l-3,-4.4 4.2,-4.2 4.4,3 a14,14 0 0 1 4.3,-1.8 Z" fill="${C.slate}"/>` +
    `<circle cx="27" cy="31" r="6" fill="${C.slateLight}"/>` +
    `<path d="M46.5,38 h4 l.7,3.4 a9,9 0 0 1 2.6,1.1 l2.9,-2 2.8,2.8 -2,2.9 a9,9 0 0 1 1.1,2.6 l3.4,.7 v4 l-3.4,.7 a9,9 0 0 1 -1.1,2.6 l2,2.9 -2.8,2.8 -2.9,-2 a9,9 0 0 1 -2.6,1.1 l-.7,3.4 h-4 l-.7,-3.4 a9,9 0 0 1 -2.6,-1.1 l-2.9,2 -2.8,-2.8 2,-2.9 a9,9 0 0 1 -1.1,-2.6 l-3.4,-.7 v-4 l3.4,-.7 a9,9 0 0 1 1.1,-2.6 l-2,-2.9 2.8,-2.8 2.9,2 a9,9 0 0 1 2.6,-1.1 Z" fill="${C.orange}" transform="translate(-3 -6)"/>` +
    `<circle cx="45.5" cy="46" r="3.8" fill="${C.orangeLight}"/>`,

  // A virtual machine: a computer drawn inside a computer.
  vm:
    `<rect x="5" y="7" width="54" height="38" rx="4.5" fill="${C.violetDeep}"/>` +
    `<rect x="9" y="11" width="46" height="30" rx="2" fill="${C.violetLight}"/>` +
    `<rect x="16" y="16" width="32" height="20" rx="2.5" fill="${C.violet}"/>` +
    `<rect x="16" y="16" width="32" height="5.5" rx="2.5" fill="${C.violetDeep}"/>` +
    `<circle cx="20" cy="18.8" r="1.2" fill="${C.white}"/><circle cx="24" cy="18.8" r="1.2" fill="${C.white}"/>` +
    `<rect x="20" y="25" width="14" height="2.6" rx="1.3" fill="${C.white}"/><rect x="20" y="30" width="22" height="2.6" rx="1.3" fill="${C.white}" opacity="0.8"/>` +
    `<path d="M26,45 H38 L40,53 H24 Z" fill="${C.violet}"/><rect x="18" y="52" width="28" height="4.5" rx="2.25" fill="${C.violetDeep}"/>`,

  // A function that runs when it is called and then stops: a lambda in a hexagon.
  function:
    `<path d="M19,7 H45 L59,32 H5 Z" fill="${C.yellow}" stroke="${C.yellow}" stroke-width="4" stroke-linejoin="round"/>` +
    `<path d="M5,32 H59 L45,57 H19 Z" fill="${C.amber}" stroke="${C.amber}" stroke-width="4" stroke-linejoin="round"/>` +
    `<path d="M24,17.5 H27.5 Q29.5,17.5 30.5,19.5 L42,46.5 M33.5,30.5 L23.5,46.5" fill="none" stroke="${C.white}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,

  // A Cloudflare Durable Object: one cube that keeps its own state, with its store on its side.
  "durable-object":
    `<path d="M32,5 L56,18 L32,31 L8,18 Z" fill="${C.violetLight}" stroke="${C.violetLight}" stroke-width="2" stroke-linejoin="round"/>` +
    `<path d="M8,18 L32,31 V59 L8,46 Z" fill="${C.violet}" stroke="${C.violet}" stroke-width="2" stroke-linejoin="round"/>` +
    `<path d="M56,18 V46 L32,59 V31 Z" fill="${C.violetDeep}" stroke="${C.violetDeep}" stroke-width="2" stroke-linejoin="round"/>` +
    `<path d="M38,36.5 V45.5 A6,3.2 0 0 0 50,40 V31 A6,3.2 0 0 1 38,36.5 Z" fill="${C.white}" opacity="0.9"/>` +
    `<path d="M38,41 A6,3.2 0 0 0 50,35.5" fill="none" stroke="${C.violetDeep}" stroke-width="1.4"/>`,

  // A program in a container: a shipping container, ridged along its side.
  container:
    `<path d="M5,22 L19,13 H59 L45,22 Z" fill="${C.orangeLight}" stroke="${C.orangeLight}" stroke-width="1.5" stroke-linejoin="round"/>` +
    `<path d="M45,22 L59,13 V43 L45,52 Z" fill="${C.orangeDeep}" stroke="${C.orangeDeep}" stroke-width="1.5" stroke-linejoin="round"/>` +
    `<rect x="5" y="22" width="40" height="30" fill="${C.orange}" stroke="${C.orange}" stroke-width="1.5" stroke-linejoin="round"/>` +
    [11, 17, 23, 29, 35]
      .map((x) => `<path d="M${x},26 V48" stroke="${C.orangeDeep}" stroke-width="2.4" stroke-linecap="round"/>`)
      .join("") +
    `<path d="M40,26 V48" stroke="${C.orangeDeep}" stroke-width="2.4" stroke-linecap="round"/>` +
    `<path d="M50,22.5 V43.5 M54.5,19.6 V40.6" stroke="${C.orange}" stroke-width="2" stroke-linecap="round"/>`,

  // A load balancer: requests coming in on one side and shared out over three.
  "load-balancer":
    `<circle cx="32" cy="32" r="27" fill="${C.lime}"/>` +
    `<path d="M13,32 H27 M27,32 C33,32 34,20 41,20 H44 M27,32 H44 M27,32 C33,32 34,44 41,44 H44" fill="none" stroke="${C.white}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M43,15.5 L50,20 L43,24.5 Z M43,27.5 L50,32 L43,36.5 Z M43,39.5 L50,44 L43,48.5 Z" fill="${C.white}" stroke="${C.white}" stroke-width="1.5" stroke-linejoin="round"/>` +
    `<circle cx="27" cy="32" r="3.6" fill="${C.limeDeep}"/>`,

  // An API gateway: a gate that every request passes through.
  gateway:
    `<path d="M4,9 Q32,15 60,9 L58.5,16.5 Q32,21 5.5,16.5 Z" fill="${C.indigoDeep}" stroke="${C.indigoDeep}" stroke-width="2" stroke-linejoin="round"/>` +
    `<rect x="11" y="16" width="8" height="42" rx="1.5" fill="${C.indigo}"/><rect x="45" y="16" width="8" height="42" rx="1.5" fill="${C.indigo}"/>` +
    `<rect x="8" y="24" width="48" height="5" rx="1.5" fill="${C.indigoDeep}"/>` +
    `<rect x="29.5" y="17" width="5" height="8" fill="${C.indigo}"/>` +
    `<rect x="9" y="54" width="12" height="4" rx="1" fill="${C.indigoDeep}"/><rect x="43" y="54" width="12" height="4" rx="1" fill="${C.indigoDeep}"/>` +
    `<path d="M22,42 H38" stroke="${C.green}" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M36,35.5 L43,42 L36,48.5 Z" fill="${C.green}" stroke="${C.green}" stroke-width="2" stroke-linejoin="round"/>`,

  // A firewall: a wall of bricks that keeps unwanted traffic out.
  firewall:
    `<rect x="5" y="14" width="54" height="42" rx="3" fill="${C.redDeep}"/>` +
    [
      [7, 16, 16],
      [25, 16, 16],
      [43, 16, 14],
      [7, 27, 7],
      [16, 27, 16],
      [34, 27, 16],
      [52, 27, 5],
      [7, 38, 16],
      [25, 38, 16],
      [43, 38, 14],
      [7, 49, 7],
      [16, 49, 16],
      [34, 49, 16],
      [52, 49, 5],
    ]
      .map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${y === 49 ? 5 : 9}" rx="1.4" fill="${C.red}"/>`)
      .join("") +
    `<path d="M32,3 C35,8 40,9 40,15.5 A8,8 0 0 1 24,15.5 C24,11 27,10 27.5,6.5 C29.5,8.5 30,10 30,12 C31.5,10 32.5,7 32,3 Z" fill="${C.yellow}"/>`,

  // DNS, the address book of the internet: a signpost that points the way.
  dns:
    `<rect x="29" y="6" width="6" height="52" rx="3" fill="${C.slate}"/>` +
    `<path d="M12,11 H45 L52,17.5 L45,24 H12 A2,2 0 0 1 10,22 V13 A2,2 0 0 1 12,11 Z" fill="${C.lime}"/>` +
    `<path d="M52,28 H19 L12,34.5 L19,41 H52 A2,2 0 0 0 54,39 V30 A2,2 0 0 0 52,28 Z" fill="${C.limeDeep}"/>` +
    `<rect x="16" y="15.8" width="20" height="3.4" rx="1.7" fill="${C.white}"/><rect x="25" y="32.8" width="22" height="3.4" rx="1.7" fill="${C.white}"/>` +
    `<rect x="21" y="55" width="22" height="4" rx="2" fill="${C.slateDeep}"/>`,

  // A content delivery network: a globe with copies kept close to people.
  cdn:
    `<circle cx="30" cy="30" r="24" fill="${C.cyan}"/>` +
    `<path d="M30,6 C20,14 20,46 30,54 M30,6 C40,14 40,46 30,54 M7,24 H53 M7,36 H53" fill="none" stroke="${C.cyanLight}" stroke-width="2.4"/>` +
    `<circle cx="30" cy="30" r="24" fill="none" stroke="${C.cyanDeep}" stroke-width="2.4"/>` +
    `<circle cx="48" cy="48" r="8" fill="${C.cyanDeep}"/><circle cx="14" cy="13" r="5" fill="${C.cyanDeep}"/><circle cx="52" cy="14" r="4.4" fill="${C.cyanDeep}"/>` +
    `<circle cx="48" cy="48" r="3" fill="${C.white}"/><circle cx="14" cy="13" r="1.9" fill="${C.white}"/><circle cx="52" cy="14" r="1.7" fill="${C.white}"/>`,

  // A website or a web app, in a browser window.
  browser:
    `<rect x="4" y="8" width="56" height="48" rx="5" fill="${C.blueLight}"/>` +
    `<path d="M9,8 H55 A5,5 0 0 1 60,13 V21 H4 V13 A5,5 0 0 1 9,8 Z" fill="${C.blue}"/>` +
    `<circle cx="11" cy="14.5" r="2" fill="${C.white}"/><circle cx="17" cy="14.5" r="2" fill="${C.white}"/><circle cx="23" cy="14.5" r="2" fill="${C.white}"/>` +
    `<rect x="29" y="12" width="25" height="5" rx="2.5" fill="${C.blueDeep}"/>` +
    `<rect x="10" y="27" width="21" height="22" rx="2.5" fill="${C.blue}"/>` +
    `<rect x="35" y="27" width="19" height="3.6" rx="1.8" fill="${C.blueDeep}"/><rect x="35" y="35" width="19" height="3.6" rx="1.8" fill="${C.blue}"/><rect x="35" y="43" width="12" height="3.6" rx="1.8" fill="${C.blue}"/>`,

  // A phone app: a phone with apps on its screen.
  phone:
    `<rect x="17" y="3" width="30" height="58" rx="6.5" fill="${C.slateDeep}"/>` +
    `<rect x="20" y="9" width="24" height="45" rx="2.5" fill="${C.blue}"/>` +
    `<rect x="28" y="5.2" width="8" height="1.9" rx="0.95" fill="${C.slate}"/><rect x="27" y="56.5" width="10" height="2" rx="1" fill="${C.slateLight}"/>` +
    [14, 25, 36]
      .map((y) => `<rect x="23.5" y="${y}" width="7.5" height="7.5" rx="2" fill="${C.white}"/><rect x="33" y="${y}" width="7.5" height="7.5" rx="2" fill="${C.blueLight}"/>`)
      .join(""),

  // A timer or schedule: a stopwatch.
  timer:
    `<rect x="27" y="3" width="10" height="6" rx="2" fill="${C.amberDeep}"/>` +
    `<path d="M46,13 L50.5,8.5" stroke="${C.amberDeep}" stroke-width="4.4" stroke-linecap="round"/>` +
    `<circle cx="32" cy="35" r="25" fill="${C.yellow}"/>` +
    `<circle cx="32" cy="35" r="19" fill="${C.white}"/>` +
    `<path d="M32,35 V22.5 M32,35 L40.5,40" stroke="${C.amberDeep}" stroke-width="3.6" stroke-linecap="round"/>` +
    `<circle cx="32" cy="35" r="3" fill="${C.amberDeep}"/>` +
    `<path d="M32,18.2 V20.4 M48.8,35 H46.6 M32,51.8 V49.6 M15.2,35 H17.4" stroke="${C.amber}" stroke-width="2.4" stroke-linecap="round"/>`,

  // A secret store: a safe, with its dial and handle, where keys and passwords are kept.
  secrets:
    `<rect x="6" y="7" width="52" height="46" rx="5" fill="${C.amber}"/>` +
    `<rect x="11" y="12" width="42" height="36" rx="3" fill="${C.yellow}"/>` +
    `<circle cx="30" cy="30" r="11" fill="${C.amberDeep}"/><circle cx="30" cy="30" r="7.5" fill="${C.yellowLight}"/>` +
    `<path d="M30,23.5 V26 M36.5,30 H34 M30,36.5 V34 M23.5,30 H26" stroke="${C.amberDeep}" stroke-width="1.8" stroke-linecap="round"/>` +
    `<circle cx="30" cy="30" r="2.4" fill="${C.amberDeep}"/>` +
    `<rect x="46" y="22" width="3.6" height="16" rx="1.8" fill="${C.amberDeep}"/>` +
    `<rect x="12" y="53" width="9" height="5" rx="1.5" fill="${C.amberDeep}"/><rect x="43" y="53" width="9" height="5" rx="1.5" fill="${C.amberDeep}"/>`,

  // A sign-in service: an identity card with a person and a tick.
  auth:
    `<rect x="4" y="12" width="56" height="40" rx="5" fill="${C.indigo}"/>` +
    `<rect x="4" y="12" width="56" height="9" rx="4" fill="${C.indigoDeep}"/><rect x="4" y="17" width="56" height="4" fill="${C.indigoDeep}"/>` +
    `<circle cx="20" cy="32" r="5.5" fill="${C.indigoLight}"/><path d="M10.5,46 C10.5,40 15,38 20,38 C25,38 29.5,40 29.5,46 Z" fill="${C.indigoLight}"/>` +
    `<rect x="34" y="28" width="19" height="3.4" rx="1.7" fill="${C.white}"/><rect x="34" y="35" width="14" height="3.4" rx="1.7" fill="${C.white}" opacity="0.8"/>` +
    `<circle cx="50" cy="48" r="9" fill="${C.green}"/><path d="M45.8,48.2 L49,51.2 L54.4,45.2" fill="none" stroke="${C.white}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,

  // Email: an envelope.
  email:
    `<rect x="4" y="12" width="56" height="40" rx="5" fill="${C.yellow}"/>` +
    `<path d="M5.5,49.5 L25,32 M58.5,49.5 L39,32" stroke="${C.amber}" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M6,15 L32,36 L58,15" fill="none" stroke="${C.amberDeep}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`,

  // An AI model: a chip with a spark.
  ai:
    [16, 26, 36, 46]
      .map(
        (p) =>
          `<rect x="${p - 1.6}" y="3" width="3.2" height="8" rx="1.6" fill="${C.pinkDeep}"/><rect x="${p - 1.6}" y="53" width="3.2" height="8" rx="1.6" fill="${C.pinkDeep}"/>` +
          `<rect x="3" y="${p - 1.6}" width="8" height="3.2" rx="1.6" fill="${C.pinkDeep}"/><rect x="53" y="${p - 1.6}" width="8" height="3.2" rx="1.6" fill="${C.pinkDeep}"/>`,
      )
      .join("") +
    `<rect x="9" y="9" width="46" height="46" rx="8" fill="${C.pink}"/>` +
    `<path d="M30,17 C31,26 33,29 42,30.5 C33,32 31,35 30,44 C29,35 27,32 18,30.5 C27,29 29,26 30,17 Z" fill="${C.white}"/>` +
    `<path d="M43,37 C43.4,40.6 44.4,41.6 48,42 C44.4,42.4 43.4,43.4 43,47 C42.6,43.4 41.6,42.4 38,42 C41.6,41.6 42.6,40.6 43,37 Z" fill="${C.pinkLight}"/>`,

  // Monitoring: a screen with a chart of how the system is doing.
  monitoring:
    `<rect x="4" y="8" width="56" height="42" rx="5" fill="${C.slateDeep}"/>` +
    `<rect x="8" y="12" width="48" height="34" rx="2.5" fill="${C.slate}"/>` +
    `<path d="M12,37 L21,28 L28,33 L37,20 L44,27 L52,17" fill="none" stroke="${C.green}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M12,42 H52" stroke="${C.slateLight}" stroke-width="1.6" stroke-linecap="round" opacity="0.6"/>` +
    `<circle cx="52" cy="17" r="3" fill="${C.greenLight}"/>` +
    `<path d="M26,50 H38 L40,56 H24 Z" fill="${C.slate}"/><rect x="19" y="55" width="26" height="4" rx="2" fill="${C.slateDeep}"/>`,
} as const;

export type PictureShape = keyof typeof SYMBOL_PICTURES;
