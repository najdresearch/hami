import { Hami } from "@najdresearch/hami";

const engine = await Hami.load({ extensions: ["privacy"] });
for (const message of ["Email ada@example.org", "راسلني على ali@example.org"]) {
  const session = engine.replace(message);
  // Only send reviewed session.text to a provider. This example stays local.
  const reply = session.text;
  console.log("Alias:", session.text);
  console.log("Restored:", session.restore(reply));
  session.close();
}
engine.close();
