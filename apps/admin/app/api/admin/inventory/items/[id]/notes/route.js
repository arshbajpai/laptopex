import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongodb";
import InventoryItem from "@/models/InventoryItem";
import InventoryNote from "@/models/InventoryNote";
import User from "@/models/User";
import { authorizeAdminRequest } from "@/utils/adminAuth";
import { ADMIN_ROLE_IDS } from "@/config/user-access";
import {
  createInventoryActivity,
  handleInventoryDatabaseError,
  normalizeNoteDoc,
  normalizeText,
} from "@/utils/inventoryServer";

const MAX_NOTE_LENGTH = 4000;

function databaseErrorResponse(error, fallbackMessage) {
  const { status, body } = handleInventoryDatabaseError(error, fallbackMessage);
  return NextResponse.json(body, { status });
}

export async function GET(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const itemId = normalizeText(params?.id);
    if (!itemId) {
      return NextResponse.json({ success: false, message: "Inventory unit id is required." }, { status: 400 });
    }

    await connectToDatabase();
    const rows = await InventoryNote.find({ itemId }).sort({ createdAt: -1 }).limit(200).lean();
    return NextResponse.json({ success: true, notes: rows.map(normalizeNoteDoc) });
  } catch (error) {
    return databaseErrorResponse(error, "Failed to load notes.");
  }
}

/**
 * Posts a note on a unit. Anyone with inventory access can write one - the point is
 * that whoever is holding the machine can flag something to an admin. The mentioned
 * users are validated against active admins so a note cannot silently name someone
 * who cannot see it.
 */
export async function POST(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const itemId = normalizeText(params?.id);
    const payload = await request.json();
    const rawBody = normalizeText(payload?.body);
    const mentionIds = Array.isArray(payload?.mentionUserIds)
      ? Array.from(new Set(payload.mentionUserIds.map((value) => normalizeText(value)).filter(Boolean)))
      : [];

    if (!itemId) {
      return NextResponse.json({ success: false, message: "Inventory unit id is required." }, { status: 400 });
    }
    if (!rawBody) {
      return NextResponse.json({ success: false, message: "Note cannot be empty." }, { status: 400 });
    }
    if (rawBody.length > MAX_NOTE_LENGTH) {
      return NextResponse.json(
        { success: false, message: `Note cannot be longer than ${MAX_NOTE_LENGTH} characters.` },
        { status: 400 },
      );
    }

    await connectToDatabase();
    const item = await InventoryItem.findById(itemId).select("_id serialNumber").lean();
    if (!item) {
      return NextResponse.json({ success: false, message: "Inventory unit not found." }, { status: 404 });
    }

    let mentions = [];
    if (mentionIds.length > 0) {
      const mentionedUsers = await User.find({
        _id: { $in: mentionIds },
        role: { $in: ADMIN_ROLE_IDS },
        isActive: { $ne: false },
      })
        .select("_id name")
        .lean();
      mentions = mentionedUsers.map((user) => ({
        userId: user._id,
        name: normalizeText(user.name),
      }));
    }

    const note = await InventoryNote.create({
      itemId: item._id,
      body: rawBody,
      author: { id: auth.admin.id, name: auth.admin.name, email: auth.admin.email },
      mentions,
    });

    await createInventoryActivity({
      itemId: item._id,
      type: "note_added",
      title: "Note added",
      description:
        mentions.length > 0
          ? `${auth.admin.name} mentioned ${mentions.map((row) => row.name).join(", ")}.`
          : rawBody.slice(0, 140),
      actor: auth.admin,
      metadata: { serialNumber: item.serialNumber, noteId: String(note._id) },
    });

    return NextResponse.json({
      success: true,
      message: "Note added.",
      note: normalizeNoteDoc(note.toObject()),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
    }
    return databaseErrorResponse(error, "Failed to add the note.");
  }
}

/** Marks a note resolved (or reopens it) once it has been dealt with. */
export async function PATCH(request, { params }) {
  const auth = await authorizeAdminRequest(request);
  if (auth.error) {
    return auth.error;
  }

  try {
    const itemId = normalizeText(params?.id);
    const payload = await request.json();
    const noteId = normalizeText(payload?.noteId);
    const isResolved = payload?.isResolved !== false;

    if (!itemId || !noteId) {
      return NextResponse.json({ success: false, message: "Note id is required." }, { status: 400 });
    }

    await connectToDatabase();
    const note = await InventoryNote.findOne({ _id: noteId, itemId });
    if (!note) {
      return NextResponse.json({ success: false, message: "Note not found." }, { status: 404 });
    }

    note.isResolved = isResolved;
    note.resolvedAt = isResolved ? new Date() : null;
    note.resolvedBy = isResolved ? { id: auth.admin.id, name: auth.admin.name } : { id: "", name: "" };
    await note.save();

    return NextResponse.json({
      success: true,
      message: isResolved ? "Note marked resolved." : "Note reopened.",
      note: normalizeNoteDoc(note.toObject()),
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ success: false, message: "Invalid JSON payload." }, { status: 400 });
    }
    return databaseErrorResponse(error, "Failed to update the note.");
  }
}
