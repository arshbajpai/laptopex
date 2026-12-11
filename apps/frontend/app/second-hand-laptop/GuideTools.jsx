"use client";
import { useState } from "react";
import { Heading, Photo, Icon, ids } from "./UI";
import s from "./guide.module.css";
const checks = [
  [
    "Display",
    47,
    36,
    "Open a solid white image, then a dark one. Look for dead pixels, bright spots, flicker or discolouration.",
  ],
  [
    "Keyboard",
    36,
    73,
    "Type a sentence, then try the number row, shortcuts and function keys. Look for missing or sticking keys.",
  ],
  ["Touchpad", 48, 87, "Drag a window across the screen. Check both clicks and two-finger scrolling."],
  [
    "USB ports",
    14,
    78,
    "Connect a device to each port. Confirm which USB-C ports support charging or external displays.",
  ],
  ["Camera", 50, 7, "Test a short video call in normal room light and check the microphone recording."],
  [
    "Speakers",
    83,
    70,
    "Play speech or music through both channels. Listen for crackling as you raise the volume.",
  ],
  [
    "Hinges",
    22,
    64,
    "Open and close the lid gently. The screen should stay at your chosen angle without wobbling.",
  ],
  [
    "Physical condition",
    77,
    89,
    "Look along the corners, base and lid for cracks or separation. Ask about any marks on the actual unit.",
  ],
  [
    "Battery",
    50,
    78,
    "Ask for a battery report and compare full charge capacity with design capacity. Check real runtime away from the charger.",
    true,
  ],
  [
    "Processor",
    48,
    24,
    "Confirm the exact CPU and generation in system information, then check your software’s requirements.",
    true,
  ],
  [
    "RAM",
    52,
    48,
    "Check the installed capacity, free slots and upgrade limits for this exact model.",
    true,
  ],
  [
    "SSD",
    70,
    45,
    "Verify the drive capacity and ask for its health report. Leave enough space for updates and your work files.",
    true,
  ],
];
export function Inspection() {
  const [selected, set] = useState(0);
  const [name, , , tip, inside] = checks[selected];
  return (
    <div className={s.inspect}>
      <div>
        <div className={s.tabs}>
          {["Exterior", "Inside"].map((label, i) => (
            <button
              key={label}
              aria-pressed={Boolean(inside) === Boolean(i)}
              onClick={() => set(i ? 8 : 0)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className={s.diagram}>
          <Photo
            name={inside ? "hardware" : "inspection"}
            alt={
              inside
                ? "Illustration of the battery, memory and cooling assembly inside a laptop"
                : "Front view of a business laptop with keyboard and display"
            }
          />
          {checks.map(
            ([part, x, y, , internal], i) =>
              Boolean(internal) === Boolean(inside) && (
                <button
                  key={part}
                  title={part}
                  style={{ left: x + "%", top: y + "%" }}
                  aria-label={"Inspect " + part}
                  aria-pressed={selected === i}
                  onClick={() => set(i)}
                >
                  {i + 1}
                </button>
              ),
          )}
        </div>
        <small>Illustrative layout. Component positions vary by model.</small>
      </div>
      <div>
        <h3>What to check on a laptop</h3>
        <p>Choose a component to see what to look for.</p>
        <div className={s.parts}>
          {checks.map(([part], i) => (
            <button key={part} aria-pressed={selected === i} onClick={() => set(i)}>
              {part}
            </button>
          ))}
        </div>
        <div className={s.tip} aria-live="polite">
          <b>
            {selected + 1}. {name}
          </b>
          <p>{tip}</p>
        </div>
      </div>
    </div>
  );
}
const defaultChecks = [
  [
    "Physical condition",
    "Build Quality: Check hinges, body, keyboard, and ports. Check the corners in good light and make sure the case sits flat.",
  ],
  [
    "Display quality",
    "Display: Size, resolution, and condition. Check readability in your usual lighting.",
  ],
  [
    "Battery health",
    "Battery: Check battery health. Compare reported capacity with the original design capacity.",
  ],
  [
    "Processor",
    "Processor: Intel Core i3/i5/i7 or AMD equivalent. Check the generation against your software requirements.",
  ],
  [
    "RAM",
    "RAM: 8GB or higher depending on usage. Consider extra capacity for virtual machines and large projects.",
  ],
  [
    "SSD storage",
    "Storage: Prefer SSD for faster performance. Allow room for your apps, files and updates.",
  ],
  ["Keyboard and touchpad", "Try every key, both clicks and the gestures you use most."],
  ["Connectivity ports", "Check USB, video output and charging against your accessories."],
  [
    "Warranty coverage",
    "Warranty: Understand available coverage. Confirm the covered parts, duration and service process for your listing.",
  ],
  [
    "Return policy",
    "Read the eligibility conditions, time limits and documentation needed for a return.",
  ],
  [
    "Operating system",
    "Operating System: Verify OS compatibility. Confirm software support and licensing.",
  ],
  [
    "Price",
    "Price: Compare specifications against the price. Include any upgrades and warranty options.",
  ],
];
export function Checklist({
  shop,
  id = ids.guide,
  title = "How to Choose the Best 2nd Hand Laptop",
  intro,
  checklist = defaultChecks,
}) {
  const [done, update] = useState([]);
  return (
    <section id={id} className={s.tinted}>
      <div className={s.wrap}>
        <div className={s.split}>
          <div>
            <Heading label="Your buying checklist">{title}</Heading>
            <p>
              {intro ?? (
                <>
                  The ideal laptop is not necessarily the one with the most attractive features but the
                  one that fits both your budget and lifestyle. Consider these key factors before
                  selection.
                </>
              )}
            </p>
            <Photo
              name="guide"
              alt="Comparing laptop specifications with a handwritten checklist"
              className={s.rounded}
            />
            <div className={s.between}>
              <b aria-live="polite">
                {done.length} of {checklist.length} checked
              </b>
              <button onClick={() => update([])}>Reset checklist</button>
            </div>
            <progress
              aria-label="Buying checklist progress"
              value={done.length}
              max={checklist.length}
            />
            <a className={s.primary} href={shop ? "#finder" : "/store/"}>
              Explore matching laptops <Icon name="arrow" />
            </a>
          </div>
          <div className={s.checks}>
            {checklist.map(([label, tip], i) => (
              <div key={label}>
                <input
                  type="checkbox"
                  aria-label={"Checked " + label}
                  checked={done.includes(i)}
                  onChange={(e) => update(e.target.checked ? [...done, i] : done.filter((n) => n !== i))}
                />
                <details>
                  <summary>{label}</summary>
                  <p>
                    {tip}{" "}
                    {checklist === defaultChecks && i === 8 && (
                      <a href="/3-year-warranty/">Read warranty terms</a>
                    )}
                    {checklist === defaultChecks && i === 9 && (
                      <a href="/20-day-return-policy/">Read return terms</a>
                    )}
                  </p>
                </details>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
const defaultSteps = [
  "Step 1: Search only for options as per your needs and estimated budget.",
  "Step 2: Select the best second-hand laptop online, depending on your needs, location, brand and usage.",
  "Step 3. Look at every product information and technical specifications available and also the physical condition of the devices.",
  "Step 4: Carefully check the listed price, and available warranty and read the return policy.",
  "Step 5. Add the chosen laptop of yours to shopping cart and securely order.",
  "Step 6: Get your laptop delivered to your doorstep and start using it for your daily needs.",
];
const defaultNames = [
  "Set a budget",
  "Choose a model",
  "Inspect the details",
  "Review coverage",
  "Place your order",
  "Receive delivery",
];
export function Journey({
  shop,
  id = ids.steps,
  title = "How to Buy a 2nd Hand Laptop Online from Laptopex",
  intro,
  steps = defaultSteps,
  names = defaultNames,
  icons = ["budget", "laptop", "search", "shield", "bag", "truck"],
  cta = "Shop 2nd Hand Laptops Online",
  stepsClass = "",
}) {
  const [current, select] = useState(0);
  return (
    <section className={s.wrap} id={id}>
      <Heading label="From shortlist to delivery">{title}</Heading>
      <p>
        {intro ?? (
          <>
            Make your online laptop search simple with the easiest buying process designed for your
            maximum convenience.
          </>
        )}
      </p>
      <div className={`${s.steps} ${stepsClass}`}>
        {steps.map((text, i) => (
          <button aria-pressed={current === i} onClick={() => select(i)} key={i}>
            <span>
              <Icon name={icons[i]} size={22} />
            </span>
            {i + 1}. {names[i]}
          </button>
        ))}
      </div>
      <div className={s.stepText} aria-live="polite">
        {steps.map((text, i) => (
          <p hidden={current !== i} key={i}>
            {text}
          </p>
        ))}
        {current < steps.length - 1 ? (
          <button className={s.link} onClick={() => select(current + 1)}>
            Next step <Icon name="arrow" />
          </button>
        ) : (
          <a className={s.link} href={shop ? "#laptops" : "/store/"}>
            {cta} <Icon name="arrow" />
          </a>
        )}
      </div>
    </section>
  );
}
export function Reviews({ reviews }) {
  const [position, set] = useState(0);
  if (!reviews.length) return null;
  return (
    <section id="reviews" className={s.reviews} aria-label="Customer reviews">
      <div className={s.wrap}>
        <div className={s.between}>
          <Heading label="Google reviews">What customers say</Heading>
          <div className={s.actions}>
            <button
              className={s.round}
              aria-label="Previous review"
              onClick={() => set((position + reviews.length - 1) % reviews.length)}
            >
              <Icon name="back" />
            </button>
            <button
              className={s.round}
              aria-label="Next review"
              onClick={() => set((position + 1) % reviews.length)}
            >
              <Icon name="arrow" />
            </button>
          </div>
        </div>
        <div className={s.quotes} aria-live="polite">
          {Array.from(
            { length: Math.min(reviews.length, 3) },
            (_, i) => reviews[(i + position) % reviews.length],
          ).map((r) => (
            <figure key={r.id}>
              <span aria-label={r.rating + " out of 5 stars"}>{"★".repeat(Math.round(r.rating))}</span>
              <blockquote>{r.text}</blockquote>
              <figcaption>{r.name}</figcaption>
            </figure>
          ))}
        </div>
        <a className={s.link} href="/reviews/">
          Read more reviews <Icon name="arrow" />
        </a>
      </div>
    </section>
  );
}
