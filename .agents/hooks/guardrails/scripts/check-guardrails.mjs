// rodeo check runs this from the project root: it fails when the guardrails file is missing or invalid.
import { GuardrailsProblem, readGuardrails } from "../guardrails-file.js";

try {
  const { file } = readGuardrails(process.cwd());
  console.log(`Guardrails file ${file} is valid.`);
} catch (error) {
  if (!(error instanceof GuardrailsProblem)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
