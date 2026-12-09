import { Express, Request, Response } from "express";
import fs from "node:fs";
import path from "node:path";
import swaggerUi from "swagger-ui-express";
import YAML from "yaml";

export function loadOpenApiDocument(): Record<string, unknown> {
  const oasPath = path.resolve(__dirname, "../../../oas3.yaml");
  const rawYaml = fs.readFileSync(oasPath, "utf8");
  return YAML.parse(rawYaml) as Record<string, unknown>;
}

export function mountSwaggerDocs(app: Express): void {
  const spec = loadOpenApiDocument();

  app.get("/api-docs.json", (_req: Request, res: Response) => {
    res.status(200).json(spec);
  });

  app.use(
    "/api-docs",
    swaggerUi.serve,
    swaggerUi.setup(spec, {
      customSiteTitle: "Trento Viva — OpenAPI 3 Docs"
    })
  );
}
