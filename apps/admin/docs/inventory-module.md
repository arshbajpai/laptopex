# Inventory Module

Tracks every physical laptop unit by serial number, the components inside it, and what
each unit has cost so far.

This module is stock and cost only. There is deliberately no GST, no tax rate, no
invoice field and no payment mode anywhere in it - billing, vendor payments, accounting
and quality testing all belong to later phases.

## Pages

| Page | Path | What it does |
| --- | --- | --- |
| Dashboard | `/inventory` | Stock counts, capital tied up, parts on the shelf, low stock, activity |
| Laptops Inventory | `/inventory/items` | Bulk intake, filters, unit register, bulk expense |
| Unit workbench | `/inventory/items/[id]` | Assignment, cost breakdown, component slots, quality testing, notes, cost ledger, activity |
| Parts Stock | `/inventory/part-stock` | Bulk-bought RAM / SSD / battery / accessory batches |
| Masters | `/inventory/masters` | Vendors, laptop models, components, expense types, quality checks |

## Cost model

```
final cost = buying price          (what the unit was bought for)
           + carrying price        (freight, packing, handling)
           + parts cost            (components fitted from parts stock)
           + expenses              (repairs and charges from the ledger)
           - recovered value       (components pulled out and moved to parts stock)
```

`partsCost` is derived from the slots on every save. `totalExpense` and `recoveredValue`
are rebuilt from the cost ledger (`InventoryCostEntry`) by `recalculateItemTotals`, so no
total is ever incremented in place and nothing drifts.

## Components and slots

Each unit has six slots: `ramSlot1`, `ramSlot2`, `storageSlot1`, `storageSlot2`,
`batteryInternal`, `batteryExternal`. Every slot records:

- `available` - whether this unit physically has the slot at all (a single-RAM-slot
  machine has `ramSlot2.available = false`)
- `soldered` - the chip is fixed on the motherboard and cannot be removed
- `source` - `purchase` (arrived inside the laptop, cost already inside the buying price)
  or `stock` (fitted from a parts batch, cost added on top)
- `sourceStockId` / `unitCost` - which batch it came from and at what price

That replaces the old approach of pointing a slot at placeholder parts named
`NO RAM` / `Slot Not Available`.

### Slot actions

| From | Action | Effect |
| --- | --- | --- |
| Empty | Install from stock | One piece leaves the batch, its cost is added to the unit |
| Empty | Record existing part | Records what came with the laptop, no cost change |
| Empty | No slot | Marks the slot as not present on this unit |
| Fitted from stock | Remove | Piece returns to its batch, its cost leaves the unit |
| Fitted with purchase | Remove | Operator values it; that value moves into a new stock batch and is logged as a recovery, lowering the unit cost |
| Fitted with purchase | Correct entry | Fixes a wrong record only - no stock movement, no cost change |
| Soldered | - | Cannot be removed, only corrected |

To undo a recovery, install the component back from parts stock; that restores both the
cost and the stock count. Recovery ledger rows are deliberately not revertable.

## Quality testing

The checklist lives in Masters &rarr; Quality Checks. Each checkpoint carries a section
(Display, Power & Battery, …), a mandatory flag, and optionally asks for a reading rather
than a plain pass/fail — battery health, for instance. A starter checklist of 26 points
can be loaded in one click while the list is still empty.

On a unit, each checkpoint is recorded as **Pass**, **Fail** or **N/A**, with an optional
remark, and the section/title/mandatory flag are snapshotted onto the result so the unit's
QC history stays readable after the master list is edited.

**The gate:** a unit cannot move to *Ready for Sale* until every mandatory checkpoint has
been recorded and none of them failed. The API rejects the status change and names the
checkpoints standing in the way; the status dropdown disables the option for the same
reason. A failed mandatory check blocks just as firmly as an unchecked one — listing a
machine with a known-bad battery is what quality testing exists to prevent.

New units can only start as New Intake, Refurbishing or Issue. Ready for Sale is reached
through testing, never at intake.

With no checkpoints defined the gate is inert, so the module stays usable before the
checklist is set up.

## Assignment

A unit can be handed to one member of the operation team (`role: operation`). Only a Super
Admin assigns or unassigns, and only active operation staff appear in the dropdown. The
unit register can be filtered by assignee, including an "Unassigned" option.

## Notes

Anyone with inventory access can leave a note on a unit and `@mention` colleagues — the
usual case being an operation team member telling an admin that a part is bad. Typing `@`
opens an autocomplete over active admin users; mentioned users are validated server-side,
so a note cannot name someone who cannot see it. Notes can be marked resolved and reopened,
and the list hides resolved ones by default.

## Guard rails

- Sold units are locked: no component changes, no expenses, no quality checks, no delete.
- Deleting a unit returns every stock-fitted component to its batch first.
- A stock batch cannot be deleted or reduced below the number of pieces already installed.
- A master (vendor, model, component, expense type) that is referenced anywhere cannot be
  deleted - mark it inactive instead.
- Installing decrements stock with a conditional update, so two people cannot both claim
  the last piece.

## Migration

Units written by the first version of the module are converted by:

```
npm run migrate:inventory:slots -- --dry-run   # preview
npm run migrate:inventory:slots                # apply
```

It renames the battery slots, fills in the new slot flags, drops any leftover `gst` /
`paymentMode` fields, and moves the old `totalExpense` running total into the ledger as
one opening entry.

## Models

`InventoryItem`, `InventoryPart`, `InventoryPartStock`, `InventoryVendor`,
`InventoryLaptopModel`, `InventoryExpenseType`, `InventoryCostEntry`, `InventoryQcPoint`,
`InventoryNote`, `InventoryActivity`.

Quality results and the assignment live on `InventoryItem` (`qcResults`, `qcStatus`,
`assignedTo`); the checklist itself is `InventoryQcPoint`.
