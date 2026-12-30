import { step } from "gagen";

export const checkout = step({
  uses: "actions/checkout@v6",
});

export const setupDeno = step({
  name: "Install deno",
  uses: "denoland/setup-deno@v2",
  with: {
    "deno-version": "canary",
  },
});
