export const FORM_FIELD_INPUT_TYPES = ["text", "tel", "email", "textarea"];
export const FORM_FIELD_PURPOSES = ["name", "phone", "email", "message", "subject", "custom"];

function baseFields() {
  return [
    {
      key: "name",
      purpose: "name",
      label: "Name",
      placeholder: "Name",
      inputType: "text",
      required: true,
      enabled: true,
    },
    {
      key: "phone",
      purpose: "phone",
      label: "Mobile Number",
      placeholder: "Mobile Number",
      inputType: "tel",
      required: true,
      enabled: true,
    },
    {
      key: "email",
      purpose: "email",
      label: "Email",
      placeholder: "Email (Optional)",
      inputType: "email",
      required: false,
      enabled: true,
    },
  ];
}

export const DEFAULT_FORM_CONFIGURATIONS = [
  {
    key: "popup-lead-form",
    name: "Popup Lead Form",
    description: "Website lead popup form",
    source: "lead-popup",
    enabled: true,
    redirectPath: "/thank-you",
    submitLabel: "Get Best Price",
    submittingLabel: "Submitting...",
    successMessage: "Thank you. We have received your message.",
    content: {
      heading: "Get Best Deal on Business Laptops",
      description: "Fill the form and our laptop expert will contact you.",
      formHeading: "Quick Enquiry",
      formDescription: "Share your details and get the best business laptop pricing.",
      bottomNote: "Our expert will call you shortly.",
      trustPoints: [
        "Imported Commercial Series",
        "3 Year Warranty",
        "20 Day Easy Return",
        "7 Day Free Trial",
      ],
    },
    fields: baseFields(),
  },
  {
    key: "contact-page-form",
    name: "Contact Page Form",
    description: "Main contact page form",
    source: "contact-page",
    enabled: true,
    redirectPath: "",
    submitLabel: "Submit",
    submittingLabel: "Submitting...",
    successMessage: "Form submitted successfully.",
    content: {
      heading: "Contact Us Form",
      description: "Fill the form and our team will connect with you shortly.",
      formHeading: "",
      formDescription: "",
      bottomNote: "",
      trustPoints: [],
    },
    fields: [
      {
        key: "name",
        purpose: "name",
        label: "Full Name",
        placeholder: "Full Name",
        inputType: "text",
        required: true,
        enabled: true,
      },
      {
        key: "email",
        purpose: "email",
        label: "Email",
        placeholder: "Email",
        inputType: "email",
        required: true,
        enabled: true,
      },
      {
        key: "phone",
        purpose: "phone",
        label: "Phone Number",
        placeholder: "Phone Number",
        inputType: "tel",
        required: true,
        enabled: true,
      },
      {
        key: "subject",
        purpose: "subject",
        label: "Subject",
        placeholder: "Subject (Optional)",
        inputType: "text",
        required: false,
        enabled: true,
      },
      {
        key: "message",
        purpose: "message",
        label: "Message",
        placeholder: "Message",
        inputType: "textarea",
        required: true,
        enabled: true,
      },
    ],
  },
  {
    key: "home-business-quote-form",
    name: "Home Business Quote Form",
    description: "Home page business quote section form",
    source: "home-business-quote",
    enabled: true,
    redirectPath: "",
    submitLabel: "Submit",
    submittingLabel: "Submitting...",
    successMessage: "Submitted successfully.",
    content: {
      heading: "",
      description: "",
      formHeading: "",
      formDescription: "",
      bottomNote: "",
      trustPoints: [],
    },
    fields: [
      ...baseFields(),
      {
        key: "message",
        purpose: "message",
        label: "Message",
        placeholder: "Message",
        inputType: "textarea",
        required: true,
        enabled: true,
      },
    ],
  },
  {
    key: "home-quote-faq-form",
    name: "Home Quote FAQ Form",
    description: "Home FAQ quote form",
    source: "home-quote-faq",
    enabled: true,
    redirectPath: "",
    submitLabel: "Submit",
    submittingLabel: "Submitting...",
    successMessage: "Submitted successfully.",
    content: {
      heading: "",
      description: "",
      formHeading: "",
      formDescription: "",
      bottomNote: "",
      trustPoints: [],
    },
    fields: [
      ...baseFields(),
      {
        key: "message",
        purpose: "message",
        label: "Message",
        placeholder: "Message",
        inputType: "textarea",
        required: true,
        enabled: true,
      },
    ],
  },
  {
    key: "city-quote-form",
    name: "City Quote Form",
    description: "City page quote form",
    source: "city-quote-form",
    enabled: true,
    redirectPath: "",
    submitLabel: "Submit",
    submittingLabel: "Submitting...",
    successMessage: "Submitted successfully.",
    content: {
      heading: "",
      description: "",
      formHeading: "",
      formDescription: "",
      bottomNote: "",
      trustPoints: [],
    },
    fields: [
      ...baseFields(),
      {
        key: "message",
        purpose: "message",
        label: "Message",
        placeholder: "Message",
        inputType: "textarea",
        required: true,
        enabled: true,
      },
    ],
  },
  {
    key: "city-partner-lead-form",
    name: "City Partner Lead Form",
    description: "City page channel partner lead form",
    source: "city-partner-lead",
    enabled: true,
    redirectPath: "",
    submitLabel: "Submit",
    submittingLabel: "Submitting...",
    successMessage: "Submitted successfully.",
    content: {
      heading: "",
      description: "",
      formHeading: "",
      formDescription: "",
      bottomNote: "",
      trustPoints: [],
    },
    fields: [
      ...baseFields(),
      {
        key: "message",
        purpose: "message",
        label: "Message",
        placeholder: "Enter your message",
        inputType: "textarea",
        required: true,
        enabled: true,
      },
    ],
  },
];

export const DEFAULT_FORM_CONFIGURATION_BY_KEY = Object.freeze(
  DEFAULT_FORM_CONFIGURATIONS.reduce((accumulator, form) => {
    accumulator[form.key] = form;
    return accumulator;
  }, {}),
);

export function normalizeFormConfigurationKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function cloneDefaultFormConfiguration(key) {
  const normalizedKey = normalizeFormConfigurationKey(key);
  const selected =
    DEFAULT_FORM_CONFIGURATION_BY_KEY[normalizedKey] || DEFAULT_FORM_CONFIGURATION_BY_KEY["contact-page-form"];
  return JSON.parse(JSON.stringify(selected));
}
