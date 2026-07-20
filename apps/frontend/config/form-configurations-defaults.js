export const FORM_CONFIGURATION_CATEGORIES = Object.freeze([
  { key: "visitor", label: "Visitor Form", order: 10 },
  { key: "auth", label: "User Authentication Forms", order: 20 },
  { key: "transactional", label: "Transactional Forms", order: 30 },
  { key: "support", label: "Support", order: 40 },
  { key: "feedback", label: "Feedback & Thanks", order: 50 },
]);

export const FORM_FIELD_INPUT_TYPES = [
  "text",
  "tel",
  "email",
  "textarea",
  "datetime-local",
  "password",
  "checkbox",
  "select",
  "url",
  "file",
];

export const FORM_FIELD_PURPOSES = [
  "name",
  "phone",
  "email",
  "message",
  "subject",
  "password",
  "confirm_password",
  "remember_me",
  "otp",
  "company",
  "issue_category",
  "priority",
  "order_number",
  "description",
  "ticket_number",
  "custom",
];

export const FORM_EMAIL_TEMPLATE_VARIABLES = [
  { token: "{{site_url}}", label: "Website URL" },
  { token: "{{login_url}}", label: "Login URL" },
  { token: "{{reset_link}}", label: "Password reset link" },
  { token: "{{verification_otp}}", label: "Verification OTP" },
  { token: "{{verification_otp_expiry_minutes}}", label: "Verification OTP expiry minutes" },
  { token: "{{form_name}}", label: "Form name" },
  { token: "{{form_key}}", label: "Form key" },
  { token: "{{form_source}}", label: "Form source" },
  { token: "{{name}}", label: "Submitted name" },
  { token: "{{phone}}", label: "Submitted phone" },
  { token: "{{email}}", label: "Submitted email" },
  { token: "{{subject}}", label: "Submitted subject" },
  { token: "{{message}}", label: "Submitted message" },
  { token: "{{looking_for}}", label: "Looking for" },
  { token: "{{product_title}}", label: "Product title" },
  { token: "{{rfid}}", label: "RFID" },
  { token: "{{page_url}}", label: "Page URL" },
  { token: "{{submitted_at}}", label: "Submitted time" },
  { token: "{{assigned_user_name}}", label: "Assigned user name" },
  { token: "{{assigned_user_email}}", label: "Assigned user email" },
  { token: "{{assigned_user_phone}}", label: "Assigned user phone" },
  { token: "{{customer_name}}", label: "Customer name" },
  { token: "{{customer_email}}", label: "Customer email" },
  { token: "{{customer_phone}}", label: "Customer phone" },
  { token: "{{order_number}}", label: "Order number" },
  { token: "{{order_total}}", label: "Order total" },
  { token: "{{payment_method}}", label: "Payment method" },
  { token: "{{payment_status}}", label: "Payment status" },
  { token: "{{order_status}}", label: "Order status" },
  { token: "{{tracking_id}}", label: "Tracking ID" },
  { token: "{{courier_name}}", label: "Courier name" },
  { token: "{{order_created_at}}", label: "Order created time" },
  { token: "{{order_items_html}}", label: "Order items HTML" },
  { token: "{{order_items_text}}", label: "Order items text" },
  { token: "{{ticket_number}}", label: "Ticket number" },
  { token: "{{ticket_subject}}", label: "Ticket subject" },
  { token: "{{ticket_status}}", label: "Ticket status" },
  { token: "{{ticket_priority}}", label: "Ticket priority" },
  { token: "{{ticket_category}}", label: "Ticket category" },
  { token: "{{ticket_description}}", label: "Ticket description" },
  { token: "{{latest_reply_message}}", label: "Latest reply message" },
  { token: "{{ticket_url}}", label: "Ticket tracking URL" },
  { token: "{{support_email}}", label: "Support email" },
  { token: "{{support_phone}}", label: "Support phone" },
  { token: "{{all_fields_html}}", label: "All submitted fields as HTML" },
  { token: "{{all_fields_text}}", label: "All submitted fields as text" },
  { token: "{{custom_fields_html}}", label: "Custom fields as HTML" },
  { token: "{{custom_fields_text}}", label: "Custom fields as text" },
];

function createUiConfig(overrides = {}) {
  return {
    category: "visitor",
    itemType: "form",
    fieldManagement: "full",
    allowContent: true,
    allowRedirectPath: true,
    allowSuccessMessage: true,
    allowSubmitLabels: true,
    allowFields: true,
    allowEmailTemplates: true,
    ...overrides,
  };
}

function createTemplateDefinition({
  key,
  title,
  note,
  recipientMode = "submitted_email",
}) {
  return {
    key,
    title,
    note,
    recipientMode,
  };
}

function createEmailTemplate({
  enabled = false,
  subject = "",
  html = "",
  recipientEmails = [],
}) {
  return {
    enabled,
    subject,
    html,
    recipientEmails,
  };
}

function createContent(overrides = {}) {
  return {
    heading: "",
    description: "",
    formHeading: "",
    formDescription: "",
    bottomNote: "",
    trustPoints: [],
    ...overrides,
  };
}

function createField({
  key,
  purpose = "custom",
  label = "",
  placeholder = "",
  inputType = "text",
  required = false,
  enabled = true,
}) {
  return {
    key,
    purpose,
    label,
    placeholder,
    inputType,
    required,
    enabled,
  };
}

function baseLeadFields() {
  return [
    createField({
      key: "name",
      purpose: "name",
      label: "Name",
      placeholder: "Name",
      inputType: "text",
      required: true,
    }),
    createField({
      key: "phone",
      purpose: "phone",
      label: "Mobile Number",
      placeholder: "Mobile Number",
      inputType: "tel",
      required: true,
    }),
    createField({
      key: "email",
      purpose: "email",
      label: "Email",
      placeholder: "Email (Optional)",
      inputType: "email",
      required: false,
    }),
  ];
}

function authFieldsForLogin() {
  return [
    createField({
      key: "email",
      purpose: "email",
      label: "Email",
      placeholder: "Email",
      inputType: "email",
      required: true,
    }),
    createField({
      key: "password",
      purpose: "password",
      label: "Password",
      placeholder: "Password",
      inputType: "password",
      required: true,
    }),
    createField({
      key: "remember_me",
      purpose: "remember_me",
      label: "Remember me",
      placeholder: "",
      inputType: "checkbox",
      required: false,
    }),
  ];
}

function authFieldsForRegister() {
  return [
    createField({
      key: "name",
      purpose: "name",
      label: "Full Name",
      placeholder: "Full Name",
      inputType: "text",
      required: true,
    }),
    createField({
      key: "email",
      purpose: "email",
      label: "Email",
      placeholder: "Email",
      inputType: "email",
      required: true,
    }),
    createField({
      key: "phone",
      purpose: "phone",
      label: "Phone",
      placeholder: "Phone",
      inputType: "tel",
      required: true,
    }),
    createField({
      key: "password",
      purpose: "password",
      label: "Password",
      placeholder: "Password",
      inputType: "password",
      required: true,
    }),
    createField({
      key: "confirm_password",
      purpose: "confirm_password",
      label: "Confirm Password",
      placeholder: "Confirm Password",
      inputType: "password",
      required: true,
    }),
    createField({
      key: "remember_me",
      purpose: "remember_me",
      label: "Remember me",
      placeholder: "",
      inputType: "checkbox",
      required: false,
    }),
  ];
}

function authFieldsForForgotPassword() {
  return [
    createField({
      key: "email",
      purpose: "email",
      label: "Email",
      placeholder: "Enter your email",
      inputType: "email",
      required: true,
    }),
  ];
}

function authFieldsForResetPassword() {
  return [
    createField({
      key: "password",
      purpose: "password",
      label: "New Password",
      placeholder: "New Password",
      inputType: "password",
      required: true,
    }),
    createField({
      key: "confirm_password",
      purpose: "confirm_password",
      label: "Confirm Password",
      placeholder: "Confirm Password",
      inputType: "password",
      required: true,
    }),
  ];
}

function supportCreateFields() {
  return [
    createField({
      key: "name",
      purpose: "name",
      label: "Full Name",
      placeholder: "Enter full name",
      inputType: "text",
      required: true,
    }),
    createField({
      key: "email",
      purpose: "email",
      label: "Email",
      placeholder: "name@company.com",
      inputType: "email",
      required: true,
    }),
    createField({
      key: "mobile",
      purpose: "phone",
      label: "Mobile Number",
      placeholder: "10 digit mobile number",
      inputType: "tel",
      required: true,
    }),
    createField({
      key: "company",
      purpose: "company",
      label: "Company (Optional)",
      placeholder: "Company name",
      inputType: "text",
      required: false,
    }),
    createField({
      key: "subject",
      purpose: "subject",
      label: "Subject",
      placeholder: "Briefly describe your issue",
      inputType: "text",
      required: true,
    }),
    createField({
      key: "issue_category",
      purpose: "issue_category",
      label: "Issue Category",
      placeholder: "",
      inputType: "select",
      required: true,
    }),
    createField({
      key: "priority",
      purpose: "priority",
      label: "Priority",
      placeholder: "",
      inputType: "select",
      required: true,
    }),
    createField({
      key: "order_number",
      purpose: "order_number",
      label: "Order Number (Optional)",
      placeholder: "e.g. LEX-ORD-10291",
      inputType: "text",
      required: false,
    }),
    createField({
      key: "description",
      purpose: "description",
      label: "Issue Description",
      placeholder: "Share complete issue details for faster resolution",
      inputType: "textarea",
      required: true,
    }),
  ];
}

function supportTrackFields() {
  return [
    createField({
      key: "ticket_number",
      purpose: "ticket_number",
      label: "Ticket Number",
      placeholder: "Enter ticket number",
      inputType: "text",
      required: true,
    }),
    createField({
      key: "email",
      purpose: "email",
      label: "Email",
      placeholder: "Enter your email",
      inputType: "email",
      required: true,
    }),
  ];
}

function supportReplyFields() {
  return [
    createField({
      key: "name",
      purpose: "name",
      label: "Name",
      placeholder: "Your name",
      inputType: "text",
      required: false,
    }),
    createField({
      key: "message",
      purpose: "message",
      label: "Reply Message",
      placeholder: "Write your reply",
      inputType: "textarea",
      required: true,
    }),
  ];
}

function createVisitorEmailNotifications(isPopupLeadForm = false) {
  if (isPopupLeadForm) {
    return {
      client: createEmailTemplate({
        subject: "Thank you {{name}}, we received your enquiry",
        html: [
          "<p>Hi {{name}},</p>",
          "<p>Thank you for contacting LaptopEx. We have received your enquiry and our team will connect with you shortly.</p>",
          "<p><strong>Reference ID:</strong> {{rfid}}</p>",
          "<p><strong>Submitted Details:</strong></p>",
          "{{all_fields_html}}",
          "<p>Regards,<br />LaptopEx Team</p>",
        ].join(""),
      }),
      admin: createEmailTemplate({
        subject: "New Popup Lead: {{name}} | {{phone}}",
        html: [
          "<p>A new popup lead has been submitted on the website.</p>",
          "<p><strong>Form:</strong> {{form_name}}<br /><strong>Page URL:</strong> {{page_url}}<br /><strong>RFID:</strong> {{rfid}}</p>",
          "<p><strong>Submitted Details:</strong></p>",
          "{{all_fields_html}}",
          "<p><strong>Assigned User:</strong> {{assigned_user_name}} | {{assigned_user_email}} | {{assigned_user_phone}}</p>",
        ].join(""),
      }),
    };
  }

  return {
    client: createEmailTemplate({
      subject: "Thank you {{name}}, we received your {{form_name}} request",
      html: [
        "<p>Hi {{name}},</p>",
        "<p>Thank you for submitting your details to LaptopEx. We have received your {{form_name}} request and our team will contact you shortly.</p>",
        "<p><strong>Reference ID:</strong> {{rfid}}</p>",
        "<p><strong>Submitted Details:</strong></p>",
        "{{all_fields_html}}",
        "<p>Regards,<br />LaptopEx Team</p>",
      ].join(""),
    }),
    admin: createEmailTemplate({
      subject: "New {{form_name}} submission: {{name}} | {{phone}}",
      html: [
        "<p>A new website form submission has been received.</p>",
        "<p><strong>Form:</strong> {{form_name}}<br /><strong>Source:</strong> {{form_source}}<br /><strong>Page URL:</strong> {{page_url}}<br /><strong>RFID:</strong> {{rfid}}</p>",
        "<p><strong>Submitted Details:</strong></p>",
        "{{all_fields_html}}",
        "<p><strong>Assigned User:</strong> {{assigned_user_name}} | {{assigned_user_email}} | {{assigned_user_phone}}</p>",
      ].join(""),
    }),
  };
}

function createDefaultConfiguration(config) {
  return {
    key: config.key,
    name: config.name,
    description: config.description || "",
    source: config.source || "",
    enabled: config.enabled !== false,
    redirectPath: config.redirectPath || "",
    submitLabel: config.submitLabel || "Submit",
    submittingLabel: config.submittingLabel || "Submitting...",
    successMessage: config.successMessage || "",
    content: createContent(config.content),
    fields: Array.isArray(config.fields) ? config.fields : [],
    emailNotifications: config.emailNotifications || {},
    ui: createUiConfig(config.ui),
    templateDefinitions: Array.isArray(config.templateDefinitions)
      ? config.templateDefinitions
      : [],
  };
}

const VISITOR_TEMPLATE_DEFINITIONS = [
  createTemplateDefinition({
    key: "client",
    title: "Client Email Template",
    note: "Sent to the email address submitted by the visitor.",
    recipientMode: "submitted_email",
  }),
  createTemplateDefinition({
    key: "admin",
    title: "Admin Email Template",
    note: "Sent to the recipient email addresses entered below.",
    recipientMode: "manual_recipients",
  }),
];

const SUPPORT_CREATE_TEMPLATE_DEFINITIONS = [
  createTemplateDefinition({
    key: "client",
    title: "Customer Ticket Created Email",
    note: "Sent to the customer after ticket creation.",
    recipientMode: "submitted_email",
  }),
  createTemplateDefinition({
    key: "admin",
    title: "Admin Ticket Created Email",
    note: "Sent to the support/admin emails entered below.",
    recipientMode: "manual_recipients",
  }),
];

const SUPPORT_REPLY_TEMPLATE_DEFINITIONS = [
  createTemplateDefinition({
    key: "customer_reply_admin",
    title: "Customer Reply Email To Admin",
    note: "Sent when the customer replies from the public support page.",
    recipientMode: "manual_recipients",
  }),
  createTemplateDefinition({
    key: "agent_reply_client",
    title: "Agent Reply Email To Customer",
    note: "Sent when an admin/support agent replies from the admin panel.",
    recipientMode: "customer_email",
  }),
  createTemplateDefinition({
    key: "customer_ticket_closed",
    title: "Customer Ticket Closed Email",
    note: "Sent when the customer closes a resolved ticket from the support page.",
    recipientMode: "customer_email",
  }),
];

const AUTH_REGISTER_TEMPLATE_DEFINITIONS = [
  createTemplateDefinition({
    key: "verification_otp",
    title: "Registration OTP Email",
    note: "Sent immediately after registration to verify the email address.",
    recipientMode: "submitted_email",
  }),
  createTemplateDefinition({
    key: "welcome",
    title: "Welcome Email",
    note: "Sent after the customer verifies their email successfully.",
    recipientMode: "submitted_email",
  }),
];

const AUTH_FORGOT_TEMPLATE_DEFINITIONS = [
  createTemplateDefinition({
    key: "reset_request",
    title: "Forgot Password Email",
    note: "Sent to the customer with the password reset link.",
    recipientMode: "submitted_email",
  }),
];

const AUTH_RESET_TEMPLATE_DEFINITIONS = [
  createTemplateDefinition({
    key: "reset_success",
    title: "Reset Password Success Email",
    note: "Sent after the password has been reset successfully.",
    recipientMode: "customer_email",
  }),
];

const TRANSACTIONAL_ORDER_CONFIRMATION_TEMPLATES = [
  createTemplateDefinition({
    key: "customer",
    title: "Customer Order Confirmation Email",
    note: "Sent to the customer after order placement.",
    recipientMode: "customer_email",
  }),
  createTemplateDefinition({
    key: "admin",
    title: "Admin Order Alert Email",
    note: "Sent to the order/admin recipient emails entered below.",
    recipientMode: "manual_recipients",
  }),
];

const TRANSACTIONAL_ORDER_STATUS_TEMPLATES = [
  createTemplateDefinition({
    key: "customer",
    title: "Customer Order Status Update Email",
    note: "Sent when order status, courier or tracking details change.",
    recipientMode: "customer_email",
  }),
];

const TRANSACTIONAL_PAYMENT_STATUS_TEMPLATES = [
  createTemplateDefinition({
    key: "customer",
    title: "Customer Payment Status Email",
    note: "Sent when payment status is updated.",
    recipientMode: "customer_email",
  }),
];

export const DEFAULT_FORM_CONFIGURATIONS = [
  createDefaultConfiguration({
    key: "popup-lead-form",
    name: "Popup Lead Form",
    description: "Website lead popup form",
    source: "lead-popup",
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
    fields: baseLeadFields(),
    emailNotifications: createVisitorEmailNotifications(true),
    templateDefinitions: VISITOR_TEMPLATE_DEFINITIONS,
  }),
  createDefaultConfiguration({
    key: "contact-page-form",
    name: "Contact Page Form",
    description: "Main contact page form",
    source: "contact-page",
    redirectPath: "/thank-you",
    successMessage: "Form submitted successfully.",
    content: {
      heading: "Contact Us Form",
      description: "Fill the form and our team will connect with you shortly.",
    },
    fields: [
      createField({
        key: "name",
        purpose: "name",
        label: "Full Name",
        placeholder: "Full Name",
        inputType: "text",
        required: true,
      }),
      createField({
        key: "email",
        purpose: "email",
        label: "Email",
        placeholder: "Email",
        inputType: "email",
        required: true,
      }),
      createField({
        key: "phone",
        purpose: "phone",
        label: "Phone Number",
        placeholder: "Phone Number",
        inputType: "tel",
        required: true,
      }),
      createField({
        key: "subject",
        purpose: "subject",
        label: "Subject",
        placeholder: "Subject (Optional)",
        inputType: "text",
        required: false,
      }),
      createField({
        key: "message",
        purpose: "message",
        label: "Message",
        placeholder: "Message",
        inputType: "textarea",
        required: true,
      }),
    ],
    emailNotifications: createVisitorEmailNotifications(),
    templateDefinitions: VISITOR_TEMPLATE_DEFINITIONS,
  }),
  createDefaultConfiguration({
    key: "home-business-quote-form",
    name: "Home Business Quote Form",
    description: "Home page business quote section form",
    source: "home-business-quote",
    redirectPath: "/thank-you",
    successMessage: "Submitted successfully.",
    fields: [
      ...baseLeadFields(),
      createField({
        key: "message",
        purpose: "message",
        label: "Message",
        placeholder: "Message",
        inputType: "textarea",
        required: true,
      }),
    ],
    emailNotifications: createVisitorEmailNotifications(),
    templateDefinitions: VISITOR_TEMPLATE_DEFINITIONS,
  }),
  createDefaultConfiguration({
    key: "home-quote-faq-form",
    name: "Home Quote FAQ Form",
    description: "Home FAQ quote form",
    source: "home-quote-faq",
    redirectPath: "/thank-you",
    successMessage: "Submitted successfully.",
    fields: [
      ...baseLeadFields(),
      createField({
        key: "message",
        purpose: "message",
        label: "Message",
        placeholder: "Message",
        inputType: "textarea",
        required: true,
      }),
    ],
    emailNotifications: createVisitorEmailNotifications(),
    templateDefinitions: VISITOR_TEMPLATE_DEFINITIONS,
  }),
  createDefaultConfiguration({
    key: "city-quote-form",
    name: "City Quote Form",
    description: "City page quote form",
    source: "city-quote-form",
    redirectPath: "/thank-you",
    successMessage: "Submitted successfully.",
    fields: [
      ...baseLeadFields(),
      createField({
        key: "message",
        purpose: "message",
        label: "Message",
        placeholder: "Message",
        inputType: "textarea",
        required: true,
      }),
    ],
    emailNotifications: createVisitorEmailNotifications(),
    templateDefinitions: VISITOR_TEMPLATE_DEFINITIONS,
  }),
  createDefaultConfiguration({
    key: "lp-bangalore-quote-form",
    name: "LP Bangalore Quote Form",
    description: "PPC landing page quote form for /lp/second-hand-laptop-bangalore",
    source: "lp-second-hand-laptop-bangalore",
    redirectPath: "/thank-you",
    submitLabel: "Get Free Quote",
    submittingLabel: "Submitting...",
    successMessage: "Thank you. Our laptop expert will contact you shortly.",
    fields: [
      ...baseLeadFields(),
      createField({
        key: "city",
        purpose: "custom",
        label: "City",
        placeholder: "City",
        inputType: "text",
        required: true,
      }),
    ],
    emailNotifications: createVisitorEmailNotifications(),
    templateDefinitions: VISITOR_TEMPLATE_DEFINITIONS,
  }),
  createDefaultConfiguration({
    key: "city-partner-lead-form",
    name: "City Partner Lead Form",
    description: "City page channel partner lead form",
    source: "city-partner-lead",
    redirectPath: "/thank-you",
    successMessage: "Submitted successfully.",
    fields: [
      ...baseLeadFields(),
      createField({
        key: "message",
        purpose: "message",
        label: "Message",
        placeholder: "Enter your message",
        inputType: "textarea",
        required: true,
      }),
    ],
    emailNotifications: createVisitorEmailNotifications(),
    templateDefinitions: VISITOR_TEMPLATE_DEFINITIONS,
  }),
  createDefaultConfiguration({
    key: "video-call-form",
    name: "Video Call Form",
    description: "Product page schedule a video call form.",
    source: "product-video-call",
    redirectPath: "/thank-you",
    submitLabel: "Schedule Video Call",
    submittingLabel: "Scheduling...",
    successMessage: "Our executive will call you back for confirmation of the video call.",
    content: {
      heading: "Schedule a Video Call",
      description:
        "Share your details and preferred date/time. Our executive will call you back to confirm the video call.",
      formHeading: "Video Call Request",
      formDescription: "Pick your preferred time and we will coordinate the call.",
      bottomNote: "Video call slots are confirmed by our team after callback verification.",
    },
    fields: [
      createField({
        key: "name",
        purpose: "name",
        label: "Full Name",
        placeholder: "Enter your full name",
        inputType: "text",
        required: true,
      }),
      createField({
        key: "phone",
        purpose: "phone",
        label: "Mobile Number",
        placeholder: "Enter your mobile number",
        inputType: "tel",
        required: true,
      }),
      createField({
        key: "preferred_date_time",
        purpose: "custom",
        label: "Preferred Date & Time",
        placeholder: "",
        inputType: "datetime-local",
        required: true,
      }),
    ],
    emailNotifications: createVisitorEmailNotifications(),
    templateDefinitions: VISITOR_TEMPLATE_DEFINITIONS,
  }),
  createDefaultConfiguration({
    key: "login-form",
    name: "Login Form",
    description: "Customer login popup form labels and button text.",
    source: "auth-login",
    submitLabel: "Login",
    submittingLabel: "Logging in...",
    content: {
      heading: "Welcome Back",
      description: "Login to your LaptopEx account",
      bottomNote: "Secure login for your customer account.",
    },
    fields: authFieldsForLogin(),
    emailNotifications: {},
    templateDefinitions: [],
    ui: {
      category: "auth",
      fieldManagement: "labels_only",
      allowRedirectPath: false,
      allowSuccessMessage: false,
    },
  }),
  createDefaultConfiguration({
    key: "register-form",
    name: "Register Form",
    description: "Customer registration form labels, verification flow, and registration emails.",
    source: "auth-register",
    submitLabel: "Create Account",
    submittingLabel: "Creating...",
    successMessage: "Account verified successfully.",
    content: {
      heading: "Create Account",
      description: "Start faster checkout with LaptopEx",
      formHeading: "Verify Email Address",
      formDescription: "Enter the 6-digit OTP sent to your email address to activate your account.",
      bottomNote: "A verification code will be sent to the submitted email address.",
    },
    fields: authFieldsForRegister(),
    emailNotifications: {
      verification_otp: createEmailTemplate({
        enabled: true,
        subject: "Verify your LaptopEx account",
        html: [
          "<p>Hi {{name}},</p>",
          "<p>Thank you for registering with LaptopEx.</p>",
          "<p>Your email verification OTP is <strong>{{verification_otp}}</strong>.</p>",
          "<p>This OTP will expire in {{verification_otp_expiry_minutes}} minutes.</p>",
          "<p>If you did not request this, you can ignore this email.</p>",
          "<p>Regards,<br />LaptopEx Team</p>",
        ].join(""),
      }),
      welcome: createEmailTemplate({
        enabled: true,
        subject: "Welcome to LaptopEx, {{name}}",
        html: [
          "<p>Hi {{name}},</p>",
          "<p>Your LaptopEx account has been verified successfully.</p>",
          "<p>You can now login and continue shopping on our website.</p>",
          "<p><a href=\"{{login_url}}\" target=\"_blank\" rel=\"noopener noreferrer\">Login to your account</a></p>",
          "<p>Regards,<br />LaptopEx Team</p>",
        ].join(""),
      }),
    },
    templateDefinitions: AUTH_REGISTER_TEMPLATE_DEFINITIONS,
    ui: {
      category: "auth",
      fieldManagement: "labels_only",
      allowRedirectPath: false,
    },
  }),
  createDefaultConfiguration({
    key: "forgot-password-form",
    name: "Forgot Password Form",
    description: "Forgot password form labels and reset link email template.",
    source: "auth-forgot-password",
    submitLabel: "Send Reset Link",
    submittingLabel: "Sending...",
    content: {
      heading: "Forgot Password",
      description: "Enter your email to receive reset link",
      bottomNote: "A password reset link will be sent to your registered email address.",
    },
    fields: authFieldsForForgotPassword(),
    emailNotifications: {
      reset_request: createEmailTemplate({
        enabled: true,
        subject: "Reset your LaptopEx password",
        html: [
          "<p>Hi {{name}},</p>",
          "<p>We received a request to reset your LaptopEx password.</p>",
          "<p><a href=\"{{reset_link}}\" target=\"_blank\" rel=\"noopener noreferrer\">Reset Password</a></p>",
          "<p>This link will expire in 30 minutes.</p>",
          "<p>If you did not request this, you can ignore this email.</p>",
        ].join(""),
      }),
    },
    templateDefinitions: AUTH_FORGOT_TEMPLATE_DEFINITIONS,
    ui: {
      category: "auth",
      fieldManagement: "labels_only",
      allowRedirectPath: false,
      allowSuccessMessage: false,
    },
  }),
  createDefaultConfiguration({
    key: "reset-password-form",
    name: "Reset Password Form",
    description: "Reset password form labels and post-reset email template.",
    source: "auth-reset-password",
    submitLabel: "Reset Password",
    submittingLabel: "Resetting...",
    successMessage: "Password reset successful. Please login.",
    content: {
      heading: "Reset Password",
      description: "Set a new password for your LaptopEx account.",
      bottomNote: "Use a strong password for better account security.",
    },
    fields: authFieldsForResetPassword(),
    emailNotifications: {
      reset_success: createEmailTemplate({
        enabled: true,
        subject: "Your LaptopEx password has been updated",
        html: [
          "<p>Hi {{name}},</p>",
          "<p>Your LaptopEx password has been reset successfully.</p>",
          "<p>If this was not done by you, please contact support immediately.</p>",
          "<p><a href=\"{{login_url}}\" target=\"_blank\" rel=\"noopener noreferrer\">Login now</a></p>",
        ].join(""),
      }),
    },
    templateDefinitions: AUTH_RESET_TEMPLATE_DEFINITIONS,
    ui: {
      category: "auth",
      fieldManagement: "labels_only",
      allowRedirectPath: false,
    },
  }),
  createDefaultConfiguration({
    key: "order-confirmation-email",
    name: "Order Confirmation",
    description: "Emails sent after order placement to the customer and internal team.",
    source: "order-create",
    emailNotifications: {
      customer: createEmailTemplate({
        enabled: true,
        subject: "Your LaptopEx order {{order_number}} is confirmed",
        html: [
          "<p>Hi {{customer_name}},</p>",
          "<p>Thank you for your order. Your order <strong>{{order_number}}</strong> has been placed successfully.</p>",
          "<p><strong>Total:</strong> {{order_total}}<br /><strong>Payment Method:</strong> {{payment_method}}<br /><strong>Payment Status:</strong> {{payment_status}}</p>",
          "<p><strong>Order Items:</strong></p>",
          "{{order_items_html}}",
          "<p>Regards,<br />LaptopEx Team</p>",
        ].join(""),
      }),
      admin: createEmailTemplate({
        enabled: true,
        subject: "New order received: {{order_number}}",
        html: [
          "<p>A new order has been placed on LaptopEx.</p>",
          "<p><strong>Order Number:</strong> {{order_number}}<br /><strong>Customer:</strong> {{customer_name}}<br /><strong>Email:</strong> {{customer_email}}<br /><strong>Phone:</strong> {{customer_phone}}</p>",
          "<p><strong>Total:</strong> {{order_total}}<br /><strong>Payment Status:</strong> {{payment_status}}</p>",
          "<p><strong>Order Items:</strong></p>",
          "{{order_items_html}}",
        ].join(""),
      }),
    },
    templateDefinitions: TRANSACTIONAL_ORDER_CONFIRMATION_TEMPLATES,
    ui: {
      category: "transactional",
      itemType: "notification",
      fieldManagement: "none",
      allowContent: false,
      allowRedirectPath: false,
      allowSuccessMessage: false,
      allowSubmitLabels: false,
      allowFields: false,
    },
  }),
  createDefaultConfiguration({
    key: "payment-status-email",
    name: "Payment Status Update",
    description: "Email sent to the customer whenever payment status changes.",
    source: "payment-status-update",
    emailNotifications: {
      customer: createEmailTemplate({
        enabled: true,
        subject: "Payment update for order {{order_number}}",
        html: [
          "<p>Hi {{customer_name}},</p>",
          "<p>There is an update on the payment for your order <strong>{{order_number}}</strong>.</p>",
          "<p><strong>Payment Status:</strong> {{payment_status}}<br /><strong>Order Status:</strong> {{order_status}}</p>",
          "<p>If you need help, please contact LaptopEx support.</p>",
        ].join(""),
      }),
    },
    templateDefinitions: TRANSACTIONAL_PAYMENT_STATUS_TEMPLATES,
    ui: {
      category: "transactional",
      itemType: "notification",
      fieldManagement: "none",
      allowContent: false,
      allowRedirectPath: false,
      allowSuccessMessage: false,
      allowSubmitLabels: false,
      allowFields: false,
    },
  }),
  createDefaultConfiguration({
    key: "order-status-email",
    name: "Order Status Update",
    description: "Email sent to the customer when order status, tracking, or courier details are updated.",
    source: "order-status-update",
    emailNotifications: {
      customer: createEmailTemplate({
        enabled: true,
        subject: "Order update for {{order_number}}",
        html: [
          "<p>Hi {{customer_name}},</p>",
          "<p>Your order <strong>{{order_number}}</strong> has been updated.</p>",
          "<p><strong>Order Status:</strong> {{order_status}}<br /><strong>Payment Status:</strong> {{payment_status}}</p>",
          "<p><strong>Courier:</strong> {{courier_name}}<br /><strong>Tracking ID:</strong> {{tracking_id}}</p>",
          "<p>Regards,<br />LaptopEx Team</p>",
        ].join(""),
      }),
    },
    templateDefinitions: TRANSACTIONAL_ORDER_STATUS_TEMPLATES,
    ui: {
      category: "transactional",
      itemType: "notification",
      fieldManagement: "none",
      allowContent: false,
      allowRedirectPath: false,
      allowSuccessMessage: false,
      allowSubmitLabels: false,
      allowFields: false,
    },
  }),
  createDefaultConfiguration({
    key: "support-ticket-form",
    name: "Support Ticket Form",
    description: "Public support ticket creation form labels and notifications.",
    source: "support-ticket-create",
    submitLabel: "Create Ticket",
    submittingLabel: "Submitting...",
    successMessage: "Support ticket created successfully.",
    content: {
      heading: "Create Support Ticket",
      description: "Share your issue and our support team will respond quickly with a ticket update.",
      bottomNote: "Keep your ticket number safe for tracking and follow-up.",
    },
    fields: supportCreateFields(),
    emailNotifications: {
      client: createEmailTemplate({
        enabled: true,
        subject: "Support ticket {{ticket_number}} created successfully",
        html: [
          "<p>Hi {{customer_name}},</p>",
          "<p>Your support ticket <strong>{{ticket_number}}</strong> has been created successfully.</p>",
          "<p><strong>Subject:</strong> {{ticket_subject}}<br /><strong>Status:</strong> {{ticket_status}}<br /><strong>Priority:</strong> {{ticket_priority}}</p>",
          "<p><strong>Description:</strong> {{ticket_description}}</p>",
          "<p>You can track your ticket using the details shared on the support page.</p>",
        ].join(""),
      }),
      admin: createEmailTemplate({
        enabled: true,
        subject: "New support ticket {{ticket_number}}: {{ticket_subject}}",
        html: [
          "<p>A new support ticket has been created on the website.</p>",
          "<p><strong>Ticket Number:</strong> {{ticket_number}}<br /><strong>Customer:</strong> {{customer_name}}<br /><strong>Email:</strong> {{customer_email}}<br /><strong>Phone:</strong> {{customer_phone}}</p>",
          "<p><strong>Category:</strong> {{ticket_category}}<br /><strong>Priority:</strong> {{ticket_priority}}<br /><strong>RFID:</strong> {{rfid}}</p>",
          "<p><strong>Description:</strong></p>",
          "<p>{{ticket_description}}</p>",
        ].join(""),
      }),
    },
    templateDefinitions: SUPPORT_CREATE_TEMPLATE_DEFINITIONS,
    ui: {
      category: "support",
      fieldManagement: "labels_only",
      allowRedirectPath: false,
    },
  }),
  createDefaultConfiguration({
    key: "support-track-form",
    name: "Support Track Form",
    description: "Public support ticket tracking form labels.",
    source: "support-ticket-track",
    submitLabel: "Track Ticket",
    submittingLabel: "Loading...",
    content: {
      heading: "Track Ticket",
      description: "Enter your ticket number and email to view the latest support status.",
    },
    fields: supportTrackFields(),
    emailNotifications: {},
    templateDefinitions: [],
    ui: {
      category: "support",
      fieldManagement: "labels_only",
      allowRedirectPath: false,
      allowSuccessMessage: false,
    },
  }),
  createDefaultConfiguration({
    key: "support-reply-form",
    name: "Support Reply Form",
    description: "Public support reply form labels and ticket reply emails.",
    source: "support-ticket-reply",
    submitLabel: "Submit Reply",
    submittingLabel: "Submitting...",
    content: {
      heading: "Ticket Reply",
      description: "Share additional information or answer the support team reply.",
      bottomNote: "Replies from the support team will be shared on this ticket thread.",
    },
    fields: supportReplyFields(),
    emailNotifications: {
      customer_reply_admin: createEmailTemplate({
        enabled: true,
        subject: "Customer replied on ticket {{ticket_number}}",
        html: [
          "<p>The customer has replied on support ticket <strong>{{ticket_number}}</strong>.</p>",
          "<p><strong>Customer:</strong> {{customer_name}}<br /><strong>Email:</strong> {{customer_email}}</p>",
          "<p><strong>Latest Reply:</strong></p>",
          "<p>{{latest_reply_message}}</p>",
        ].join(""),
      }),
      agent_reply_client: createEmailTemplate({
        enabled: true,
        subject: "Update on your support ticket {{ticket_number}}",
        html: [
          "<p>Hi {{customer_name}},</p>",
          "<p>Our support team has replied to your ticket <strong>{{ticket_number}}</strong>.</p>",
          "<p><strong>Latest Reply:</strong></p>",
          "<p>{{latest_reply_message}}</p>",
          "<p><strong>Current Status:</strong> {{ticket_status}}</p>",
        ].join(""),
      }),
      customer_ticket_closed: createEmailTemplate({
        enabled: true,
        subject: "Ticket {{ticket_number}} closed successfully",
        html: [
          "<p>Hi {{customer_name}},</p>",
          "<p>Your support ticket <strong>{{ticket_number}}</strong> has been marked as <strong>Closed</strong>.</p>",
          "<p><strong>Subject:</strong> {{ticket_subject}}<br /><strong>Current Status:</strong> {{ticket_status}}</p>",
          "<p>If you need more help, you can create a new support ticket from the support page.</p>",
        ].join(""),
      }),
    },
    templateDefinitions: SUPPORT_REPLY_TEMPLATE_DEFINITIONS,
    ui: {
      category: "support",
      fieldManagement: "labels_only",
      allowRedirectPath: false,
      allowSuccessMessage: false,
    },
  }),
  createDefaultConfiguration({
    key: "thank-you-page",
    name: "Thank You Page",
    description: "Thank you page content shown after successful lead submission.",
    source: "thank-you-page",
    content: {
      heading: "Thank You!",
      description: "Your request has been received successfully. Our laptop expert will contact you shortly.",
      formDescription: "Meanwhile you can explore our business laptop range.",
      trustPoints: [
        "3 Year Warranty",
        "20 Day Easy Return",
        "Imported Business Laptops",
        "Trusted by 1000+ Businesses",
      ],
    },
    fields: [
      createField({
        key: "primary_cta",
        purpose: "custom",
        label: "View Laptops",
        inputType: "text",
        required: false,
      }),
      createField({
        key: "secondary_cta",
        purpose: "custom",
        label: "Chat on WhatsApp",
        inputType: "text",
        required: false,
      }),
    ],
    emailNotifications: {},
    templateDefinitions: [],
    ui: {
      category: "feedback",
      itemType: "page",
      fieldManagement: "labels_only",
      allowRedirectPath: false,
      allowSuccessMessage: false,
      allowSubmitLabels: false,
      allowEmailTemplates: false,
    },
  }),
  createDefaultConfiguration({
    key: "blog-comment-form",
    name: "Blog Comment Form",
    description: "Blog comment submission form labels and messages.",
    source: "blog-comment-form",
    submitLabel: "Submit Comment",
    submittingLabel: "Submitting...",
    successMessage: "Your comment is awaiting moderation.",
    content: {
      heading: "Leave a Comment",
      description: "Share your thoughts. Your comment will be visible after moderation.",
    },
    fields: [
      createField({
        key: "name",
        purpose: "name",
        label: "Name",
        inputType: "text",
        required: true,
      }),
      createField({
        key: "email",
        purpose: "email",
        label: "Email",
        inputType: "email",
        required: true,
      }),
      createField({
        key: "website",
        purpose: "custom",
        label: "Website (optional)",
        inputType: "url",
        required: false,
      }),
      createField({
        key: "comment",
        purpose: "message",
        label: "Comment",
        inputType: "textarea",
        required: true,
      }),
    ],
    emailNotifications: {},
    templateDefinitions: [],
    ui: {
      category: "feedback",
      fieldManagement: "labels_only",
      allowRedirectPath: false,
      allowEmailTemplates: false,
    },
  }),
  createDefaultConfiguration({
    key: "product-review-form",
    name: "Product Review Form",
    description: "Product review form labels and messages.",
    source: "product-review-form",
    submitLabel: "Submit Review",
    submittingLabel: "Submitting...",
    successMessage: "Thank you! Your review will be published after admin approval.",
    content: {
      heading: "Write a Review",
      description: "Share your purchase experience for this product.",
      formHeading: "Ratings & Reviews",
      formDescription: "Real buyer feedback for this product.",
    },
    fields: [
      createField({ key: "name", purpose: "name", label: "Name *", inputType: "text", required: true }),
      createField({ key: "email", purpose: "email", label: "Email *", inputType: "email", required: true }),
      createField({ key: "ratingProductQuality", purpose: "custom", label: "Product Quality", inputType: "text" }),
      createField({ key: "ratingService", purpose: "custom", label: "LaptopEx Service", inputType: "text" }),
      createField({ key: "ratingDelivery", purpose: "custom", label: "Delivery Experience", inputType: "text" }),
      createField({ key: "ratingSupport", purpose: "custom", label: "After Sales Support", inputType: "text" }),
      createField({ key: "comment", purpose: "message", label: "Comment (optional)", inputType: "textarea" }),
      createField({ key: "experienceText", purpose: "custom", label: "Experience (optional)", inputType: "text" }),
      createField({ key: "valueForMoneyText", purpose: "custom", label: "Value for Money (optional)", inputType: "text" }),
      createField({ key: "images", purpose: "custom", label: "Images (max 5)", inputType: "file" }),
      createField({ key: "videos", purpose: "custom", label: "Video (max 1, 20MB)", inputType: "file" }),
      createField({ key: "consent", purpose: "custom", label: "I confirm this review is based on my purchase.", inputType: "checkbox" }),
    ],
    emailNotifications: {},
    templateDefinitions: [],
    ui: {
      category: "feedback",
      fieldManagement: "labels_only",
      allowRedirectPath: false,
      allowEmailTemplates: false,
    },
  }),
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
    DEFAULT_FORM_CONFIGURATION_BY_KEY[normalizedKey] ||
    DEFAULT_FORM_CONFIGURATION_BY_KEY["contact-page-form"];
  return JSON.parse(JSON.stringify(selected));
}
