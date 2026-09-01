// Zorgt dat tests een eigen, wegwerpbare sqlite-database gebruiken i.p.v. de development-db.
// Elk testbestand draait in vitest in een eigen geïsoleerde worker en krijgt dus ook z'n eigen
// bestandsnaam — anders delen parallelle testbestanden hetzelfde sqlite-bestand, en kan de
// "beforeEach: DELETE FROM ..." van het ene bestand data van een gelijktijdig lopend ander
// testbestand wegvegen (ontdekt als intermitterend falende test tijdens paper-lab-ontwikkeling).
import path from "node:path";
const unique = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
process.env.DATABASE_FILE = path.join(__dirname, "..", "data", `crypto-radar.test.${unique}.db`);
