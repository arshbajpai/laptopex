import { NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import connectToDatabase from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import {
  mapWordpressPhonePeSettingsToPayload,
  toAdminCheckoutSettings,
} from "@/utils/checkoutSettingsPayload";

const execFileAsync = promisify(execFile);

function extractPhpConstant(configText, constantName) {
  const pattern = new RegExp(
    `define\\(\\s*['"]${constantName}['"]\\s*,\\s*['"]([^'"]*)['"]\\s*\\)`,
    "i",
  );
  const match = configText.match(pattern);
  return match?.[1] || "";
}

function extractTablePrefix(configText) {
  const match = configText.match(/\$table_prefix\s*=\s*['"]([^'"]+)['"]\s*;/i);
  return match?.[1] || "wp_";
}

function parseSerializedPhpMap(serialized) {
  const input = String(serialized || "");
  const result = {};
  const keyValueRegex =
    /s:\d+:"([^"]+)";(?:s:\d+:"([^"]*)"|i:(\d+)|b:([01]));/g;

  let match = keyValueRegex.exec(input);
  while (match) {
    const [, key, stringValue, intValue, boolValue] = match;
    if (stringValue !== undefined) {
      result[key] = stringValue;
    } else if (intValue !== undefined) {
      result[key] = intValue;
    } else if (boolValue !== undefined) {
      result[key] = boolValue === "1" ? "yes" : "no";
    }
    match = keyValueRegex.exec(input);
  }

  return result;
}

async function runMysqlQuery({ user, password, host, database, query }) {
  const candidateExecutables = [
    process.env.MYSQL_BIN,
    "C:\\xampp\\mysql\\bin\\mysql.exe",
    "mysql",
  ].filter(Boolean);

  let lastError = null;

  for (const executable of candidateExecutables) {
    const args = ["-N", "-B", "-u", user || "root"];
    if (host) {
      const [hostname, port] = String(host).split(":");
      if (hostname) {
        args.push("-h", hostname);
      }
      if (port) {
        args.push("-P", port);
      }
    }
    if (password) {
      args.push(`-p${password}`);
    }
    args.push(database, "-e", query);

    try {
      const { stdout } = await execFileAsync(executable, args, {
        windowsHide: true,
      });
      return stdout;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error("Unable to execute mysql command.");
}

export async function POST(request) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const wpConfigPath =
      process.env.WP_CONFIG_PATH ||
      path.resolve(process.cwd(), "..", "wp-config.php");
    const wpConfigText = await fs.readFile(wpConfigPath, "utf8");

    const database = extractPhpConstant(wpConfigText, "DB_NAME");
    const user = extractPhpConstant(wpConfigText, "DB_USER");
    const password = extractPhpConstant(wpConfigText, "DB_PASSWORD");
    const host = extractPhpConstant(wpConfigText, "DB_HOST") || "localhost";
    const tablePrefix = extractTablePrefix(wpConfigText);

    if (!database || !user) {
      return NextResponse.json(
        { success: false, message: "Could not read WordPress DB config." },
        { status: 400 },
      );
    }

    const query = `SELECT option_value FROM ${tablePrefix}options WHERE option_name='woocommerce_phonepe_settings' LIMIT 1;`;
    const stdout = await runMysqlQuery({ user, password, host, database, query });
    const rawOptionValue = String(stdout || "").trim();
    if (!rawOptionValue) {
      return NextResponse.json(
        { success: false, message: "PhonePe settings not found in WordPress database." },
        { status: 404 },
      );
    }

    const parsedMap = parseSerializedPhpMap(rawOptionValue);
    const phonePePayload = mapWordpressPhonePeSettingsToPayload(parsedMap);
    if (!phonePePayload) {
      return NextResponse.json(
        {
          success: false,
          message: "Unable to parse required PhonePe fields from WordPress settings.",
        },
        { status: 400 },
      );
    }

    await connectToDatabase();

    const settings = await Settings.findOneAndUpdate(
      {},
      { $set: phonePePayload },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    ).lean();

    return NextResponse.json({
      success: true,
      message: "PhonePe credentials imported from WordPress successfully.",
      settings: toAdminCheckoutSettings(settings),
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message:
          error?.message || "Failed to import PhonePe credentials from WordPress.",
      },
      { status: 500 },
    );
  }
}
