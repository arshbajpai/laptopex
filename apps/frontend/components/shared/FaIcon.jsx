import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faInstagram, faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import {
  faArrowRotateLeft,
  faArrowsRotate,
  faArrowUpRightFromSquare,
  faAward,
  faBan,
  faBars,
  faBatteryHalf,
  faBoxOpen,
  faBriefcase,
  faBuilding,
  faCar,
  faCartShopping,
  faCertificate,
  faChartLine,
  faCheck,
  faCircleCheck,
  faClipboardCheck,
  faClipboardList,
  faClock,
  faDisplay,
  faDoorOpen,
  faFileInvoice,
  faHardDrive,
  faKeyboard,
  faLaptop,
  faMicrochip,
  faTemperatureHigh,
  faUserCheck,
  faArrowRight,
  faBolt,
  faCity,
  faFilm,
  faGraduationCap,
  faHandHoldingDollar,
  faHeadset,
  faHouseLaptop,
  faIndianRupeeSign,
  faIndustry,
  faLaptopCode,
  faLayerGroup,
  faLocationDot,
  faMagnifyingGlass,
  faMoneyBillWave,
  faPhone,
  faPlaneDeparture,
  faPlug,
  faRetweet,
  faStar,
  faRocket,
  faRotate,
  faRotateLeft,
  faShield,
  faScrewdriverWrench,
  faShieldHalved,
  faSliders,
  faSmileBeam,
  faSquareCheck,
  faStoreSlash,
  faTrain,
  faTruckFast,
  faUsers,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { faCommentDots, faHandshake, faUser } from "@fortawesome/free-regular-svg-icons";

const ICONS = {
  solid: {
    "fa-arrow-rotate-left": faArrowRotateLeft,
    "fa-arrow-right": faArrowRight,
    "fa-arrows-rotate": faArrowsRotate,
    "fa-arrow-up-right-from-square": faArrowUpRightFromSquare,
    "fa-award": faAward,
    "fa-ban": faBan,
    "fa-bars": faBars,
    "fa-battery-half": faBatteryHalf,
    "fa-bolt": faBolt,
    "fa-box-open": faBoxOpen,
    "fa-briefcase": faBriefcase,
    "fa-building": faBuilding,
    "fa-car": faCar,
    "fa-cart-shopping": faCartShopping,
    "fa-certificate": faCertificate,
    "fa-chart-line": faChartLine,
    "fa-check": faCheck,
    "fa-city": faCity,
    "fa-circle-check": faCircleCheck,
    "fa-clipboard-check": faClipboardCheck,
    "fa-clipboard-list": faClipboardList,
    "fa-clock": faClock,
    "fa-display": faDisplay,
    "fa-door-open": faDoorOpen,
    "fa-file-invoice": faFileInvoice,
    "fa-film": faFilm,
    "fa-graduation-cap": faGraduationCap,
    "fa-hand-holding-dollar": faHandHoldingDollar,
    "fa-hard-drive": faHardDrive,
    "fa-headset": faHeadset,
    "fa-house-laptop": faHouseLaptop,
    "fa-indian-rupee-sign": faIndianRupeeSign,
    "fa-industry": faIndustry,
    "fa-keyboard": faKeyboard,
    "fa-laptop": faLaptop,
    "fa-laptop-code": faLaptopCode,
    "fa-layer-group": faLayerGroup,
    "fa-location-dot": faLocationDot,
    "fa-magnifying-glass": faMagnifyingGlass,
    "fa-microchip": faMicrochip,
    "fa-money-bill-wave": faMoneyBillWave,
    "fa-phone": faPhone,
    "fa-plane-departure": faPlaneDeparture,
    "fa-plug": faPlug,
    "fa-retweet": faRetweet,
    "fa-star": faStar,
    "fa-rocket": faRocket,
    "fa-rotate": faRotate,
    "fa-rotate-left": faRotateLeft,
    "fa-shield": faShield,
    "fa-screwdriver-wrench": faScrewdriverWrench,
    "fa-shield-halved": faShieldHalved,
    "fa-sliders": faSliders,
    "fa-smile-beam": faSmileBeam,
    "fa-square-check": faSquareCheck,
    "fa-store-slash": faStoreSlash,
    "fa-temperature-high": faTemperatureHigh,
    "fa-train": faTrain,
    "fa-truck-fast": faTruckFast,
    "fa-user-check": faUserCheck,
    "fa-users": faUsers,
    "fa-xmark": faXmark,
  },
  regular: {
    "fa-comment-dots": faCommentDots,
    "fa-handshake": faHandshake,
    "fa-user": faUser,
  },
  brands: {
    "fa-instagram": faInstagram,
    "fa-whatsapp": faWhatsapp,
  },
};

const VARIANT_BY_CLASS = {
  "fa-solid": "solid",
  fas: "solid",
  "fa-regular": "regular",
  far: "regular",
  "fa-brands": "brands",
  fab: "brands",
};

function normalizeIconName(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "";
  }

  return text.startsWith("fa-") ? text : `fa-${text}`;
}

function parseLegacyIconClass(iconClassName) {
  const tokens = String(iconClassName || "")
    .split(/\s+/)
    .map((item) => item.trim())
    .filter(Boolean);

  let variant = "";
  let name = "";

  tokens.forEach((token) => {
    if (!variant && VARIANT_BY_CLASS[token]) {
      variant = VARIANT_BY_CLASS[token];
      return;
    }

    if (!name && token.startsWith("fa-") && !VARIANT_BY_CLASS[token]) {
      name = token;
    }
  });

  return {
    variant: variant || "solid",
    name: normalizeIconName(name),
  };
}

export default function FaIcon({
  name = "",
  variant = "solid",
  iconClassName = "",
  className = "",
  ...props
}) {
  const parsed = iconClassName ? parseLegacyIconClass(iconClassName) : null;
  const resolvedVariant = parsed?.variant || variant;
  const resolvedName = parsed?.name || normalizeIconName(name);

  const iconDefinition =
    ICONS[resolvedVariant]?.[resolvedName] ||
    ICONS.solid[resolvedName] ||
    ICONS.regular[resolvedName] ||
    ICONS.brands[resolvedName];

  // An unregistered name renders nothing. That is deliberate — but be aware it
  // has a second-order effect: inside a fixed two-column grid such as
  // `grid-cols-[22px_1fr]`, returning null makes the NEXT sibling the first grid
  // item, so the text lands in the icon track and wraps one word per line. If a
  // layout suddenly collapses, check here first.
  //
  // Every icon this app uses must be imported and mapped above. Adding a name to
  // a config without adding it here fails silently in production; scripts/
  // qa-city-page.cjs cross-checks the two so it fails the build instead.
  if (!iconDefinition) {
    if (process.env.NODE_ENV !== "production" && resolvedName) {
      console.warn(`[FaIcon] "${resolvedName}" is not registered — nothing will render.`);
    }
    return null;
  }

  return <FontAwesomeIcon icon={iconDefinition} className={className} {...props} />;
}
