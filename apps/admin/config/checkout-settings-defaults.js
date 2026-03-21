function buildPincodeRange(start, end) {
  const min = Number(start);
  const max = Number(end);
  if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) {
    return [];
  }

  const codes = [];
  for (let value = min; value <= max; value += 1) {
    codes.push(String(value).padStart(6, "0"));
  }
  return codes;
}

const DELHI_PINCODES = buildPincodeRange(110001, 110096);
const GURGAON_PINCODES = buildPincodeRange(122001, 122022);
const NOIDA_PINCODES = buildPincodeRange(201301, 201318);
const GHAZIABAD_PINCODES = buildPincodeRange(201001, 201017);
const FARIDABAD_PINCODES = buildPincodeRange(121001, 121013);
const BANGALORE_PINCODES = buildPincodeRange(560001, 560120);

const EXTRA_NCR_PINCODES = [
  "201102",
  "201009",
  "201010",
  "201012",
  "201014",
  "201306",
  "201308",
  "201310",
  "203207",
  "122050",
  "122051",
];

const PAY_AFTER_DELIVERY_PINCODE_SET = new Set([
  ...DELHI_PINCODES,
  ...GURGAON_PINCODES,
  ...NOIDA_PINCODES,
  ...GHAZIABAD_PINCODES,
  ...FARIDABAD_PINCODES,
  ...BANGALORE_PINCODES,
  ...EXTRA_NCR_PINCODES,
]);

export const DEFAULT_PAY_AFTER_DELIVERY_PINCODES = Array.from(PAY_AFTER_DELIVERY_PINCODE_SET).sort();

export const DEFAULT_CHECKOUT_SETTINGS = {
  codConfirmationFee: 100,
  codMessage:
    "100 rup has to be pay for Order confirmation, our Executive will call you for order confirmation before order placement.",
  payAfterDeliveryMessage:
    "Place the order. Our technical person will visit your place, you have to pay only if you are satisfied. After that you have 20 Days Return and Replacement. At least your satisfaction is important for us.",
  payAfterDeliveryPincodes: DEFAULT_PAY_AFTER_DELIVERY_PINCODES,
  phonePe: {
    enabled: true,
    merchantId: "",
    saltKey: "",
    saltIndex: "1",
    environment: "PRODUCTION",
  },
};
