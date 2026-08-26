// Zorgt dat tests een eigen, wegwerpbare sqlite-database gebruiken i.p.v. de development-db.
import path from "node:path";
process.env.DATABASE_FILE = path.join(__dirname, "..", "data", "crypto-radar.test.db");
