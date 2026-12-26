import { SMTPServer } from "smtp-server";
import { simpleParser } from "mailparser";
import { MongoClient } from "mongodb";
import Anthropic from "@anthropic-ai/sdk";
import dotenv from "dotenv";

dotenv.config();

async function saveToDatabase(record) {
  const username = encodeURIComponent(process.env.MONGODB_USERNAME);
  const password = encodeURIComponent(process.env.MONGODB_PASSWORD);

  const client = new MongoClient(
    `mongodb://${username}:${password}@localhost/?authMechanism=DEFAULT`
  );

  try {
    const database = client.db("share-the-pie");
    const collection = database.collection("receipts");

    const result = await collection.insertOne(record);

    console.log(`Record saved with id ${result.insertedId}`);
  } finally {
    await client.close();
  }
}

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const text = { type: "string" };
const number = { type: "number" };
const object = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false
});

const receiptSchema = object({
  transaction: object({ datetime: text, merchant: text }),
  items: { type: "array", items: object({ name: text, price: number }) },
  total: object({ subtotal: number, tax: number, tip: number, total: number })
});

async function parseWithClaude(emailData) {
  const response = await anthropic.beta.messages.create({
    model: "claude-opus-5-6",
    max_tokens: 16000,
    // If a safety filter declines by mistake, retry on another Claude model.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: {
      effort: "low",
      format: { type: "json_schema", schema: receiptSchema }
    },
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: `<email>\n${emailData}\n</email>` },
          {
            type: "text",
            text: "when did this transaction occur? what was the merchant's name? create a list of the items, excluding items that have zero price or no price or blank price, and show the grand total amount and tax and tip that is shown on this receipt, where the subtotal, tax, and tip needs to add up to the grand total"
          }
        ]
      }
    ]
  });

  if (response.stop_reason !== "end_turn") {
    throw new Error(`Claude stopped early: ${response.stop_reason}`);
  }

  return JSON.parse(
    response.content.filter((block) => block.type === "text").at(-1).text
  );
}

const server = new SMTPServer({
  onData(stream, session, callback) {
    simpleParser(stream, {}, async (err, emailData) => {
      if (err) {
        console.log("error: ", err);
      }

      let parsedReceipt = await parseWithClaude(emailData.html);

      let record = {
        receipt: {
          original: emailData,
          parsed: parsedReceipt
        },
        groupId: emailData.to.text.replace(`@${process.env.DOMAIN_NAME}`, "")
      };

      await saveToDatabase(record).catch(console.dir);

      stream.on("end", callback);
    });
  },
  disabledCommands: ["AUTH"]
});

server.listen(process.env.SERVER_SMTP_PORT, process.env.SERVER_IP, () => {
  console.log(
    `Server started on ${process.env.SERVER_IP} at port ${process.env.SERVER_SMTP_PORT}\n\nListening for emails sent to *@${process.env.DOMAIN_NAME}`
  );
});
