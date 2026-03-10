#!/usr/bin/env node
/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { MongoClient, ObjectId } = require("mongodb");
const { PutObjectCommand, S3Client } = require("@aws-sdk/client-s3");

function readIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
    return "";
  }
  return fs.readFileSync(filePath, "utf8");
}

function parseEnvText(text) {
  const result = {};
  const lines = String(text || "").split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }

  return result;
}

function loadConfig(projectRoot) {
  const env = {
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env"))),
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env.local"))),
  };

  return {
    mongo: {
      uri: env.MONGODB_URI || "",
      dbName: env.MONGODB_DB || "laptopex",
    },
    s3: {
      bucket: env.S3_BUCKET || "",
      endpoint: String(env.S3_ENDPOINT || "").replace(/\/+$/, ""),
      region: env.S3_REGION || "us-east-1",
      accessKey: env.S3_ACCESS_KEY || "",
      secretKey: env.S3_SECRET_KEY || "",
      basePath: String(env.S3_BASE_PATH || "")
        .trim()
        .replace(/\\/g, "/")
        .replace(/^\/+|\/+$/g, ""),
    },
  };
}

function parseWpConfig(wpConfigText) {
  const getDefine = (name) => {
    const regex = new RegExp(`define\\(\\s*['\"]${name}['\"]\\s*,\\s*['\"]([^'\"]*)['\"]\\s*\\)`);
    const match = wpConfigText.match(regex);
    return match ? match[1] : "";
  };

  const prefixMatch = wpConfigText.match(/\$table_prefix\s*=\s*['\"]([^'\"]+)['\"]\s*;/);
  const dbHostRaw = getDefine("DB_HOST") || "localhost";
  const [host, portRaw] = dbHostRaw.split(":");

  return {
    dbName: getDefine("DB_NAME"),
    dbUser: getDefine("DB_USER"),
    dbPassword: getDefine("DB_PASSWORD"),
    dbHost: host || "localhost",
    dbPort: Number.parseInt(portRaw || "3306", 10) || 3306,
    tablePrefix: prefixMatch ? prefixMatch[1] : "wp_",
  };
}

function runMysqlQuery(mysqlConfig, query) {
  const mysqlBin = process.env.MYSQL_BIN || "C:\\xampp\\mysql\\bin\\mysql.exe";
  const args = [
    "-h",
    mysqlConfig.dbHost,
    "-P",
    String(mysqlConfig.dbPort),
    "-u",
    mysqlConfig.dbUser,
  ];

  if (mysqlConfig.dbPassword) {
    args.push(`-p${mysqlConfig.dbPassword}`);
  }

  args.push("-D", mysqlConfig.dbName, "-N", "-B", "-e", query);
  return execFileSync(mysqlBin, args, { encoding: "utf8", maxBuffer: 1024 * 1024 * 256 }).trim();
}

function queryTabRows(mysqlConfig, query) {
  const output = runMysqlQuery(mysqlConfig, query);
  if (!output) {
    return [];
  }

  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split("\t"));
}

function normalizeText(value) {
  return String(value || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function decodeHexValue(value) {
  if (!value || value === "NULL") {
    return "";
  }

  try {
    return Buffer.from(value, "hex").toString("utf8");
  } catch {
    return "";
  }
}

function parseDate(value) {
  if (!value || String(value).startsWith("0000-00-00")) {
    return new Date();
  }
  const normalized = String(value).trim().replace(" ", "T");
  const date = new Date(normalized.endsWith("Z") ? normalized : `${normalized}Z`);
  if (Number.isNaN(date.getTime())) {
    return new Date();
  }
  return date;
}

function parsePositiveInt(value, fallback = 0) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback;
  }
  return parsed;
}

function chunkArray(values, size) {
  const result = [];
  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size));
  }
  return result;
}

function decodeHtml(value) {
  const input = String(value || "");
  return input
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;/gi, "'")
    .replace(/&#0*10;/gi, "\n")
    .replace(/&#0*13;/gi, "\n")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&");
}

function htmlToText(value) {
  const input = decodeHtml(value);
  return input
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*\/p\s*>/gi, "\n")
    .replace(/<\s*p[^>]*>/gi, "")
    .replace(/<\s*\/div\s*>/gi, "\n")
    .replace(/<\s*div[^>]*>/gi, "")
    .replace(/<\s*\/li\s*>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "- ")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function escapeRegExp(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractSerializedString(serialized, key) {
  const source = String(serialized || "");
  if (!source || !key) {
    return "";
  }

  const regex = new RegExp(`s:\\d+:\"${escapeRegExp(key)}\";s:\\d+:\"((?:\\\\.|[^\"])*)\";`, "i");
  const match = source.match(regex);
  if (!match) {
    return "";
  }

  return match[1]
    .replace(/\\\\/g, "\\")
    .replace(/\\\"/g, '"')
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "");
}

function slugify(value = "") {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalizeTicketNumber(value, fallbackWpId) {
  const text = normalizeText(value).toUpperCase();
  if (!text) {
    return `LEX-WP-${fallbackWpId}`;
  }

  const cleaned = text.replace(/\s+/g, "").replace(/[^A-Z0-9-]/g, "");
  if (!cleaned) {
    return `LEX-WP-${fallbackWpId}`;
  }

  if (/^LEX\d+$/i.test(cleaned)) {
    return cleaned.replace(/^LEX/i, "LEX-");
  }

  return cleaned;
}

function statusFromWp(statusRaw) {
  const status = normalizeText(statusRaw).toLowerCase();
  if (status === "closed") {
    return "closed";
  }
  if (status === "open") {
    return "open";
  }
  if (status === "new") {
    return "new";
  }
  if (status === "resolved") {
    return "resolved";
  }
  return "open";
}

function parseIp(value) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  const match = text.match(/(\d{1,3}(?:\.\d{1,3}){3})/);
  return match ? match[1] : text;
}

function sanitizePathSegment(value) {
  return String(value || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\/+|\/+$/g, "");
}

function encodePathSegments(value) {
  return String(value || "")
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function toS3PublicUrl(config, key) {
  return `${config.endpoint}/${sanitizePathSegment(config.bucket)}/${encodePathSegments(key)}`;
}

function contentTypeFromExt(filePath) {
  const extension = path.extname(String(filePath || "")).toLowerCase();
  switch (extension) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    case ".svg":
      return "image/svg+xml";
    case ".mp4":
      return "video/mp4";
    default:
      return "application/octet-stream";
  }
}

function extractUploadUrls(rawValue) {
  const text = decodeHtml(rawValue)
    .replace(/\\\//g, "/")
    .replace(/\s+/g, " ");

  const matches = text.match(/https?:\/\/[^\s"'<>]+\/wp-content\/uploads\/[^\s"'<>]+/gi);
  return Array.isArray(matches) ? Array.from(new Set(matches)) : [];
}

function toRelativeUploadPath(url) {
  const normalized = String(url || "");
  const marker = "/wp-content/uploads/";
  const idx = normalized.toLowerCase().indexOf(marker);
  if (idx === -1) {
    return "";
  }

  const relative = normalized.slice(idx + marker.length).split("?")[0].split("#")[0];
  return sanitizePathSegment(decodeURIComponent(relative));
}

function originalSizeCandidate(relativePath) {
  const extension = path.extname(relativePath);
  const fileName = path.basename(relativePath, extension);
  const directory = path.dirname(relativePath);
  const stripped = fileName.replace(/-\d+x\d+$/i, "");
  if (stripped === fileName) {
    return "";
  }
  const combined = directory && directory !== "." ? `${directory}/${stripped}${extension}` : `${stripped}${extension}`;
  return sanitizePathSegment(combined);
}

function extractNumericSuffix(ticketNumber) {
  const match = String(ticketNumber || "").match(/(\d+)(?!.*\d)/);
  if (!match) {
    return 0;
  }
  return parsePositiveInt(match[1], 0);
}

async function maybeReadFile(filePath) {
  try {
    return fs.readFileSync(filePath);
  } catch {
    return null;
  }
}

async function migrateUploadFromUrl({
  sourceUrl,
  s3Client,
  s3Config,
  localUploadsRoot,
  uploadCache,
}) {
  const relativePath = toRelativeUploadPath(sourceUrl);
  if (!relativePath) {
    return null;
  }

  if (uploadCache.has(relativePath)) {
    return uploadCache.get(relativePath);
  }

  const candidates = [relativePath, originalSizeCandidate(relativePath)].filter(Boolean);
  let selectedRelative = "";
  let buffer = null;

  for (const candidate of candidates) {
    const localFilePath = path.join(localUploadsRoot, ...candidate.split("/"));
    const fileBuffer = await maybeReadFile(localFilePath);
    if (fileBuffer) {
      selectedRelative = candidate;
      buffer = fileBuffer;
      break;
    }
  }

  if (!buffer) {
    const response = await fetch(sourceUrl);
    if (!response.ok) {
      return null;
    }
    buffer = Buffer.from(await response.arrayBuffer());
    selectedRelative = relativePath;
  }

  const key = `${s3Config.prefix}/support/wordpress/${sanitizePathSegment(selectedRelative)}`;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: s3Config.bucket,
      Key: key,
      Body: buffer,
      ContentType: contentTypeFromExt(selectedRelative),
    }),
  );

  const payload = {
    key,
    url: toS3PublicUrl(s3Config, key),
    fileName: path.basename(selectedRelative),
    contentType: contentTypeFromExt(selectedRelative),
    sizeBytes: buffer.length,
  };

  uploadCache.set(relativePath, payload);
  uploadCache.set(selectedRelative, payload);
  return payload;
}

async function transformMessageAndAttachments({
  rawContent,
  s3Client,
  s3Config,
  localUploadsRoot,
  uploadCache,
}) {
  const uploadUrls = extractUploadUrls(rawContent);
  let text = decodeHtml(rawContent).replace(/\\\//g, "/");
  const attachments = [];

  for (const sourceUrl of uploadUrls) {
    const attachment = await migrateUploadFromUrl({
      sourceUrl,
      s3Client,
      s3Config,
      localUploadsRoot,
      uploadCache,
    });

    if (!attachment) {
      continue;
    }

    if (!attachments.some((item) => item.url === attachment.url)) {
      attachments.push(attachment);
    }

    text = text.split(sourceUrl).join(attachment.url);
  }

  return {
    message: htmlToText(text),
    attachments,
  };
}

function ensureUniqueTicketNumber(desired, wpPostId, ticketOwners) {
  const ownerKey = `wp:${wpPostId}`;
  const base = normalizeText(desired) || `LEX-WP-${wpPostId}`;
  let candidate = base;
  let counter = 1;

  while (ticketOwners.has(candidate) && ticketOwners.get(candidate) !== ownerKey) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }

  ticketOwners.set(candidate, ownerKey);
  return candidate;
}

async function run() {
  const projectRoot = process.cwd();
  const wpConfigPath = path.resolve(projectRoot, "..", "wp-config.php");
  if (!fs.existsSync(wpConfigPath)) {
    throw new Error(`wp-config.php not found at ${wpConfigPath}`);
  }

  const config = loadConfig(projectRoot);
  if (!config.mongo.uri) {
    throw new Error("MONGODB_URI not found in .env/.env.local");
  }
  if (!config.s3.bucket || !config.s3.endpoint || !config.s3.accessKey || !config.s3.secretKey) {
    throw new Error("S3 credentials are required in .env.local");
  }

  const wpConfigText = fs.readFileSync(wpConfigPath, "utf8");
  const mysqlConfig = parseWpConfig(wpConfigText);
  const prefix = mysqlConfig.tablePrefix;

  const ticketRows = queryTabRows(
    mysqlConfig,
    `
SELECT
  ID,
  post_author,
  post_status,
  post_date_gmt,
  post_modified_gmt,
  HEX(post_title),
  HEX(post_content)
FROM \`${prefix}posts\`
WHERE post_type='kbs_ticket'
  AND post_status NOT IN ('trash', 'auto-draft')
ORDER BY ID;
`,
  ).map((row) => ({
    id: parsePositiveInt(row[0], 0),
    postAuthor: parsePositiveInt(row[1], 0),
    postStatus: normalizeText(row[2]).toLowerCase(),
    createdAt: parseDate(row[3]),
    updatedAt: parseDate(row[4]),
    title: decodeHexValue(row[5]),
    content: decodeHexValue(row[6]),
  }));

  if (ticketRows.length === 0) {
    console.log("No WordPress support tickets found.");
    return;
  }

  const ticketIds = ticketRows.map((item) => item.id);

  const ticketMeta = new Map();
  const wantedTicketMeta = [
    "_kbs_ticket_number",
    "_kbs_ticket_form_data",
    "_kbs_ticket_user_email",
    "_kbs_ticket_user_ip",
    "_kbs_ticket_submission_origin",
    "_kbs_ticket_agent_id",
    "_kbs_ticket_customer_id",
    "_kbs_ticket_last_reply_by",
    "_kbs_ticket_closed_date",
    "_kbs_ticket_key",
  ];

  for (const chunk of chunkArray(ticketIds, 250)) {
    const rows = queryTabRows(
      mysqlConfig,
      `
SELECT
  post_id,
  meta_key,
  HEX(meta_value)
FROM \`${prefix}postmeta\`
WHERE post_id IN (${chunk.join(",")})
  AND meta_key IN (${wantedTicketMeta.map((item) => `'${item}'`).join(",")});
`,
    );

    for (const row of rows) {
      const postId = parsePositiveInt(row[0], 0);
      const metaKey = normalizeText(row[1]);
      const metaValue = decodeHexValue(row[2]);
      if (!postId || !metaKey) {
        continue;
      }
      const current = ticketMeta.get(postId) || {};
      current[metaKey] = metaValue;
      ticketMeta.set(postId, current);
    }
  }

  const replyRows = queryTabRows(
    mysqlConfig,
    `
SELECT
  ID,
  post_parent,
  post_author,
  post_status,
  post_date_gmt,
  HEX(post_content)
FROM \`${prefix}posts\`
WHERE post_type='kbs_ticket_reply'
  AND post_parent IN (${ticketIds.join(",")})
ORDER BY post_parent ASC, ID ASC;
`,
  ).map((row) => ({
    id: parsePositiveInt(row[0], 0),
    parentId: parsePositiveInt(row[1], 0),
    postAuthor: parsePositiveInt(row[2], 0),
    postStatus: normalizeText(row[3]).toLowerCase(),
    createdAt: parseDate(row[4]),
    content: decodeHexValue(row[5]),
  }));

  const replyIds = replyRows.map((item) => item.id);
  const replyMeta = new Map();
  if (replyIds.length > 0) {
    for (const chunk of chunkArray(replyIds, 250)) {
      const rows = queryTabRows(
        mysqlConfig,
        `
SELECT
  post_id,
  meta_key,
  HEX(meta_value)
FROM \`${prefix}postmeta\`
WHERE post_id IN (${chunk.join(",")})
  AND meta_key IN ('_kbs_reply_participant', '_kbs_reply_agent_id', '_kbs_reply_customer_id', '_kbs_reply_resolution');
`,
      );

      for (const row of rows) {
        const postId = parsePositiveInt(row[0], 0);
        const metaKey = normalizeText(row[1]);
        const metaValue = decodeHexValue(row[2]);
        if (!postId || !metaKey) {
          continue;
        }
        const current = replyMeta.get(postId) || {};
        current[metaKey] = metaValue;
        replyMeta.set(postId, current);
      }
    }
  }

  const termCategoryRows = queryTabRows(
    mysqlConfig,
    `
SELECT
  t.term_id,
  HEX(t.name),
  HEX(t.slug)
FROM \`${prefix}term_taxonomy\` tt
JOIN \`${prefix}terms\` t ON t.term_id = tt.term_id
WHERE tt.taxonomy='ticket_category';
`,
  );

  const categoryByTermId = new Map();
  for (const row of termCategoryRows) {
    const termId = parsePositiveInt(row[0], 0);
    if (!termId) {
      continue;
    }
    categoryByTermId.set(termId, {
      name: decodeHexValue(row[1]),
      slug: slugify(decodeHexValue(row[2]) || decodeHexValue(row[1]) || "other-support"),
    });
  }

  const wpUserIds = new Set();
  for (const ticket of ticketRows) {
    if (ticket.postAuthor > 0) {
      wpUserIds.add(ticket.postAuthor);
    }
    const meta = ticketMeta.get(ticket.id) || {};
    const agentId = parsePositiveInt(meta._kbs_ticket_agent_id, 0);
    const customerId = parsePositiveInt(meta._kbs_ticket_customer_id, 0);
    if (agentId > 0) {
      wpUserIds.add(agentId);
    }
    if (customerId > 0) {
      wpUserIds.add(customerId);
    }
  }
  for (const reply of replyRows) {
    if (reply.postAuthor > 0) {
      wpUserIds.add(reply.postAuthor);
    }
    const meta = replyMeta.get(reply.id) || {};
    const agentId = parsePositiveInt(meta._kbs_reply_agent_id, 0);
    const customerId = parsePositiveInt(meta._kbs_reply_customer_id, 0);
    if (agentId > 0) {
      wpUserIds.add(agentId);
    }
    if (customerId > 0) {
      wpUserIds.add(customerId);
    }
  }

  const wpUsers = new Map();
  if (wpUserIds.size > 0) {
    const rows = queryTabRows(
      mysqlConfig,
      `
SELECT
  ID,
  HEX(display_name),
  HEX(user_email),
  HEX(user_login)
FROM \`${prefix}users\`
WHERE ID IN (${Array.from(wpUserIds).join(",")});
`,
    );

    for (const row of rows) {
      const id = parsePositiveInt(row[0], 0);
      if (!id) {
        continue;
      }
      wpUsers.set(id, {
        id,
        name: normalizeText(decodeHexValue(row[1])),
        email: normalizeEmail(decodeHexValue(row[2])),
        login: normalizeText(decodeHexValue(row[3])),
      });
    }
  }

  const mongoClient = new MongoClient(config.mongo.uri, {
    serverSelectionTimeoutMS: 30000,
  });
  await mongoClient.connect();

  const db = mongoClient.db(config.mongo.dbName);
  const supportTicketsCollection = db.collection("supporttickets");
  const usersCollection = db.collection("users");
  const settingsCollection = db.collection("settings");

  const existingTickets = await supportTicketsCollection
    .find({}, { projection: { _id: 1, ticketNumber: 1, importedFromWordpress: 1 } })
    .toArray();

  const ticketOwners = new Map();
  for (const doc of existingTickets) {
    const ticketNumber = normalizeText(doc.ticketNumber);
    if (!ticketNumber) {
      continue;
    }

    const owner = doc?.importedFromWordpress?.wpPostId
      ? `wp:${parsePositiveInt(doc.importedFromWordpress.wpPostId, 0)}`
      : `doc:${String(doc._id)}`;

    ticketOwners.set(ticketNumber, owner);
  }

  const wpEmails = Array.from(
    new Set(
      Array.from(wpUsers.values())
        .map((item) => normalizeEmail(item.email))
        .filter(Boolean),
    ),
  );

  const mongoUsersByEmail = new Map();
  if (wpEmails.length > 0) {
    const mongoUsers = await usersCollection
      .find(
        { email: { $in: wpEmails } },
        {
          projection: {
            _id: 1,
            name: 1,
            email: 1,
            mobileNumber: 1,
            whatsappNumber: 1,
            phone: 1,
          },
        },
      )
      .toArray();

    for (const user of mongoUsers) {
      const email = normalizeEmail(user.email);
      if (!email) {
        continue;
      }
      mongoUsersByEmail.set(email, user);
    }
  }

  const s3PrefixBase = config.s3.basePath ? `${config.s3.basePath}/laptopex` : "laptopex";
  const s3Config = {
    bucket: config.s3.bucket,
    endpoint: config.s3.endpoint,
    prefix: sanitizePathSegment(s3PrefixBase),
  };

  const s3Client = new S3Client({
    endpoint: config.s3.endpoint,
    region: config.s3.region,
    credentials: {
      accessKeyId: config.s3.accessKey,
      secretAccessKey: config.s3.secretKey,
    },
  });

  const localUploadsRoot = path.resolve(projectRoot, "..", "wp-content", "uploads");
  const uploadCache = new Map();

  const repliesByTicketId = new Map();
  for (const reply of replyRows) {
    const arr = repliesByTicketId.get(reply.parentId) || [];
    arr.push(reply);
    repliesByTicketId.set(reply.parentId, arr);
  }

  let upserted = 0;
  let updated = 0;
  let totalRepliesImported = 0;
  let totalMediaMigrated = 0;
  let maxTicketSequence = 2441;

  for (const ticket of ticketRows) {
    const meta = ticketMeta.get(ticket.id) || {};
    const formData = normalizeText(meta._kbs_ticket_form_data);

    const firstName = normalizeText(extractSerializedString(formData, "kbs-first-name"));
    const lastName = normalizeText(extractSerializedString(formData, "kbs-last-name"));
    const fullName = normalizeText(`${firstName} ${lastName}`);
    const company = normalizeText(extractSerializedString(formData, "kbs-company-name"));
    const mobile = normalizeText(extractSerializedString(formData, "kbs-mobile-number"));
    const emailFromForm = normalizeEmail(extractSerializedString(formData, "kbs-email-address"));
    const subjectFromForm = normalizeText(extractSerializedString(formData, "kbs-subject"));
    const issueCategoryTermId = parsePositiveInt(extractSerializedString(formData, "kbs-issue-category"), 0);
    const descriptionFromForm = extractSerializedString(formData, "kbs-description");

    const customerId = parsePositiveInt(meta._kbs_ticket_customer_id, 0);
    const customerUser = customerId > 0 ? wpUsers.get(customerId) : null;

    const customerName =
      fullName ||
      normalizeText(customerUser?.name) ||
      normalizeText(ticket.title) ||
      "Customer";
    const customerEmail =
      emailFromForm || normalizeEmail(meta._kbs_ticket_user_email) || normalizeEmail(customerUser?.email);

    if (!customerEmail) {
      continue;
    }

    const desiredTicketNumber = normalizeTicketNumber(meta._kbs_ticket_number, ticket.id);
    const ticketNumber = ensureUniqueTicketNumber(desiredTicketNumber, ticket.id, ticketOwners);
    const sequence = extractNumericSuffix(ticketNumber);
    if (sequence > maxTicketSequence) {
      maxTicketSequence = sequence;
    }

    const agentWpId = parsePositiveInt(meta._kbs_ticket_agent_id, 0);
    const agentWpUser = agentWpId > 0 ? wpUsers.get(agentWpId) : null;
    const agentEmail = normalizeEmail(agentWpUser?.email);
    const mappedAssignee = agentEmail ? mongoUsersByEmail.get(agentEmail) : null;

    const primaryContent = descriptionFromForm || ticket.content;
    const transformedInitial = await transformMessageAndAttachments({
      rawContent: primaryContent,
      s3Client,
      s3Config,
      localUploadsRoot,
      uploadCache,
    });

    totalMediaMigrated += transformedInitial.attachments.length;

    const allReplies = [];
    if (transformedInitial.message || transformedInitial.attachments.length > 0) {
      allReplies.push({
        authorType: "customer",
        authorName: customerName,
        authorEmail: customerEmail,
        message: transformedInitial.message || "Ticket raised.",
        attachments: transformedInitial.attachments,
        source: "wordpress_import",
        createdAt: ticket.createdAt,
        updatedAt: ticket.createdAt,
      });
    }

    const ticketReplies = repliesByTicketId.get(ticket.id) || [];
    for (const reply of ticketReplies) {
      const replyMetaItem = replyMeta.get(reply.id) || {};
      const participantEmail = normalizeEmail(replyMetaItem._kbs_reply_participant);
      const replyAgentId = parsePositiveInt(replyMetaItem._kbs_reply_agent_id, 0);
      const replyCustomerId = parsePositiveInt(replyMetaItem._kbs_reply_customer_id, 0);

      let authorType = "agent";
      if (participantEmail && participantEmail === customerEmail) {
        authorType = "customer";
      } else if (reply.postAuthor === 0 && !replyAgentId) {
        authorType = "customer";
      } else if (replyCustomerId && customerId && replyCustomerId === customerId) {
        authorType = "customer";
      }

      const replyWpUser = wpUsers.get(reply.postAuthor) || wpUsers.get(replyAgentId) || wpUsers.get(replyCustomerId);
      const authorName =
        authorType === "customer"
          ? customerName
          : normalizeText(replyWpUser?.name) || "Support Team";
      const authorEmail =
        authorType === "customer"
          ? customerEmail
          : normalizeEmail(replyWpUser?.email);

      const transformedReply = await transformMessageAndAttachments({
        rawContent: reply.content,
        s3Client,
        s3Config,
        localUploadsRoot,
        uploadCache,
      });

      totalMediaMigrated += transformedReply.attachments.length;

      if (!transformedReply.message && transformedReply.attachments.length === 0) {
        continue;
      }

      allReplies.push({
        authorType,
        authorName,
        authorEmail,
        message: transformedReply.message || "Attachment shared.",
        attachments: transformedReply.attachments,
        source: "wordpress_import",
        createdAt: reply.createdAt,
        updatedAt: reply.createdAt,
      });
    }

    totalRepliesImported += allReplies.length;

    const status = statusFromWp(ticket.postStatus);
    const issueCategory = categoryByTermId.get(issueCategoryTermId)?.slug || "other-support";
    const pageUrl = normalizeText(meta._kbs_ticket_submission_origin);
    const ipAddress = parseIp(meta._kbs_ticket_user_ip);

    const lastReply = allReplies.length > 0 ? allReplies[allReplies.length - 1] : null;
    const lastReplyAt = lastReply?.createdAt || ticket.updatedAt || ticket.createdAt;
    const lastCustomerReply = [...allReplies].reverse().find((item) => item.authorType === "customer") || null;
    const lastAgentReply = [...allReplies].reverse().find((item) => item.authorType === "agent") || null;

    const closedAtRaw = normalizeText(meta._kbs_ticket_closed_date);
    const closedAt = closedAtRaw ? parseDate(closedAtRaw) : status === "closed" ? lastReplyAt : null;

    const doc = {
      ticketNumber,
      source: "wordpress_import",
      status,
      priority: "medium",
      subject: subjectFromForm || normalizeText(ticket.title) || `Support Ticket ${ticketNumber}`,
      description: transformedInitial.message || normalizeText(htmlToText(ticket.content)),
      issueCategory,
      orderNumber: "",
      customer: {
        name: customerName,
        email: customerEmail,
        mobile,
        company,
      },
      rfid: "",
      pageUrl,
      ipAddress,
      assignedUserId: mappedAssignee?._id || null,
      assignedUserName: normalizeText(mappedAssignee?.name || agentWpUser?.name),
      assignedUserEmail: normalizeEmail(mappedAssignee?.email || agentWpUser?.email),
      assignedUserPhone: normalizeText(
        mappedAssignee?.mobileNumber || mappedAssignee?.whatsappNumber || mappedAssignee?.phone,
      ),
      attachments: transformedInitial.attachments,
      replies: allReplies,
      metadata: {
        importedAt: new Date(),
        wpTicketKey: normalizeText(meta._kbs_ticket_key),
      },
      closedAt,
      resolvedAt: status === "resolved" ? lastReplyAt : null,
      lastReplyAt,
      lastCustomerReplyAt: lastCustomerReply?.createdAt || null,
      lastAgentReplyAt: lastAgentReply?.createdAt || null,
      unreadForCustomer: Boolean(lastReply && lastReply.authorType === "agent"),
      unreadForAgent: Boolean(lastReply && lastReply.authorType === "customer" && status !== "closed"),
      importedFromWordpress: {
        wpPostId: ticket.id,
        wpCustomerId: customerId,
        wpTicketNumber: normalizeText(meta._kbs_ticket_number),
        wpTicketKey: normalizeText(meta._kbs_ticket_key),
      },
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt || new Date(),
    };

    const result = await supportTicketsCollection.updateOne(
      { "importedFromWordpress.wpPostId": ticket.id },
      {
        $set: doc,
        $setOnInsert: { _id: new ObjectId() },
      },
      { upsert: true },
    );

    if (result.upsertedCount > 0) {
      upserted += 1;
    } else {
      updated += 1;
    }
  }

  await settingsCollection.updateOne(
    {},
    {
      $setOnInsert: {
        supportTicketPrefix: "LEX-",
      },
      $max: {
        supportLastTicketNumber: maxTicketSequence,
      },
    },
    { upsert: true },
  );

  await mongoClient.close();

  console.log(
    JSON.stringify(
      {
        wordpressTicketsFound: ticketRows.length,
        upserted,
        updated,
        repliesImported: totalRepliesImported,
        migratedMediaFiles: totalMediaMigrated,
        maxTicketSequence,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("Support ticket import failed:", error.message);
  process.exit(1);
});
