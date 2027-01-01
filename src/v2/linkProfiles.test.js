import configure from "../../app.config";
import { expo as config } from "../../app.json";
import { build } from "../../eas.json";
import { records } from "./catalog";
import { invitation, linkedPuzzle } from "./sharing";

const { id } = records[0];
const original = process.env;
afterEach(() => {
  process.env = original;
});

test.each([
  ["production", true, true, true],
  ["ios-web-handoff", false, true, true],
  ["beta", false, false, false],
])(
  "%s uses the matching signing capabilities and invitation",
  (profile, apple, google, https) => {
    process.env = {
      ...original,
      EXPO_PUBLIC_APP_ONLY_LINKS: "0",
      IOS_WEB_HANDOFF: "0",
      ...build[profile].env,
    };
    const result = configure({ config });
    expect(result.scheme).toBe("ordinarypuzzles");
    expect(result.ios.associatedDomains).toEqual(
      apple ? ["applinks:ordinarypuzzles.com"] : undefined,
    );
    expect(result.android.intentFilters?.[0].data).toEqual(
      google
        ? [{ scheme: "https", host: "ordinarypuzzles.com", pathPrefix: "/p/" }]
        : undefined,
    );
    expect(
      invitation(id, build[profile].env?.EXPO_PUBLIC_APP_ONLY_LINKS === "1"),
    ).toContain(
      https
        ? `https://ordinarypuzzles.com/p/${id}/`
        : `ordinarypuzzles://p/${id}/`,
    );
    expect(linkedPuzzle(`ordinarypuzzles://p/${id}/`)).toBe(id);
  },
);
