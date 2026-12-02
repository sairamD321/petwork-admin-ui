/** Who the order is for: just a name and mobile number, asked at checkout and printed on the receipt. */
export interface Customer {
  name: string;
  mobile: string;
}

export type CustomerErrors = Partial<Record<keyof Customer, string>>;

export function validateCustomer(c: Customer): CustomerErrors {
  const errors: CustomerErrors = {};
  if (c.name.trim().length < 2) errors.name = "Enter the customer's name";
  if (!/^\d{10}$/.test(c.mobile)) errors.mobile = 'Enter a 10-digit mobile number';
  return errors;
}
