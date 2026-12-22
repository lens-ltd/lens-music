import { Injectable } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';

/** The AvsVersionId of the vendored `allowed-value-sets.xsd`. */
export const ERN_AVS_VERSION_ID = '12';

const XSD_DIRECTORY = join(__dirname, 'xsd');
const ERN_SCHEMA = 'release-notification.xsd';
const AVS_SCHEMA = 'allowed-value-sets.xsd';

export interface DdexValidationResult {
  valid: boolean;
  /** One line per problem, with the line of the message it is on. */
  errors: string[];
}

interface XmlLint {
  validateXML(options: {
    xml: Array<{ fileName: string; contents: string }>;
    schema: Array<{ fileName: string; contents: string }>;
    preload: Array<{ fileName: string; contents: string }>;
    initialMemoryPages?: number;
    maxMemoryPages?: number;
  }): Promise<{ valid: boolean; errors: Array<{ message: string; loc: { lineNumber: number } | null }> }>;
  memoryPages: { GiB: number };
}

/**
 * Checks a generated message against the vendored ERN 4.3 schema (DDEX-7).
 * A message that fails is never packaged. Runs libxml2 compiled to
 * WebAssembly, so the API needs no native build and no `xmllint` on the host.
 */
@Injectable()
export class DdexValidatorService {
  private schemas?: { ern: string; avs: string };

  private loadSchemas(): { ern: string; avs: string } {
    this.schemas ??= {
      ern: readFileSync(join(XSD_DIRECTORY, ERN_SCHEMA), 'utf8'),
      avs: readFileSync(join(XSD_DIRECTORY, AVS_SCHEMA), 'utf8'),
    };
    return this.schemas;
  }

  async validate(xml: string): Promise<DdexValidationResult> {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const xmllint: XmlLint = require('xmllint-wasm');
    const { ern, avs } = this.loadSchemas();
    const result = await xmllint.validateXML({
      xml: [{ fileName: 'message.xml', contents: xml }],
      schema: [{ fileName: ERN_SCHEMA, contents: ern }],
      preload: [{ fileName: AVS_SCHEMA, contents: avs }],
      // The allowed-value sets are 3.5 MB of schema; the default 16 MB is too little.
      initialMemoryPages: 1024,
      maxMemoryPages: xmllint.memoryPages.GiB,
    });
    return {
      valid: result.valid,
      errors: result.errors.map((error) =>
        error.loc ? `line ${error.loc.lineNumber}: ${error.message}` : error.message,
      ),
    };
  }
}
