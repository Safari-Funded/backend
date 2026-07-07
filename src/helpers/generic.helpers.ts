import z from "zod";

export const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid ID");
export const generateNumericCode = (length: number): string => {
  let code = "";
  code += Math.floor(Math.random() * 9 + 1).toString();
  for (let i = 1; i < length; i++) {
    code += Math.floor(Math.random() * 10).toString();
  }
  return code;
};
