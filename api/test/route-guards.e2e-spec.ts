import { INestApplication, ParseUUIDPipe, RequestMethod } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { getMetadataStorage } from 'class-validator';
import { MetadataScanner, ModulesContainer, Reflector } from '@nestjs/core';
import {
  ANY_PERMISSION_KEY,
  PERMISSIONS_KEY,
  PUBLIC_KEY,
} from '../src/common/decorators/permissions.decorator';
import { getMetadataArgsStorage } from 'typeorm';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../src/common/guards/permissions.guard';
import { PERMISSION_AREAS, PERMISSIONS } from '../src/constants/permission.constants';
import { SYSTEM_ROLES } from '../src/constants/system-roles.constants';
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { createTestApp } from './utils/create-test-app';

const INVENTORY = join(__dirname, '../../docs/security/api-inventory.md');

interface Route {
  name: string;
  address: string;
  permissions: string[];
  publicReason?: string;
  guards: unknown[];
  /** The class each `@Body()` parameter is declared with, as it stands at run time. */
  bodies: Array<{ field?: string; type?: new () => object }>;
  /** Ids in the address, or in a query field of its own, that no pipe checks. */
  uncheckedIds: string[];
  loneSizes: string[];
}

type RouteArgs = Record<string, { index: number; data?: string; pipes: unknown[] }>;
const argsOf = (metatype: object, methodName: string): RouteArgs =>
  Reflect.getMetadata(ROUTE_ARGS_METADATA, metatype, methodName) ?? {};

const uncheckedIdsOf = (metatype: object, methodName: string): string[] =>
  Object.entries(argsOf(metatype, methodName))
    .filter(([key, { data, pipes }]) => {
      const kind = Number(key.split(':')[0]);
      const isId =
        (kind === RouteParamtypes.PARAM && /^id$|Id$/.test(data ?? 'id')) ||
        (kind === RouteParamtypes.QUERY && /Id$/.test(data ?? ''));
      return isId && !pipes.some((pipe) => pipe === ParseUUIDPipe || pipe instanceof ParseUUIDPipe);
    })
    .map(([, { data }]) => data ?? 'every parameter');

const bodiesOf = (metatype: object, prototype: object, methodName: string): Route['bodies'] => {
  const args = argsOf(metatype, methodName);
  const types = Reflect.getMetadata('design:paramtypes', prototype, methodName) ?? [];
  return Object.entries(args)
    .filter(([key]) => Number(key.split(':')[0]) === RouteParamtypes.BODY)
    .map(([, { index, data }]) => ({ field: data, type: types[index] }));
};

/**
 * Walks every route the application registers (RBAC-5). An endpoint must name
 * the permission it needs, or say out loud that it needs none.
 */
describe('Route guards (e2e)', () => {
  let app: INestApplication;
  let routes: Route[];

  beforeAll(async () => {
    app = await createTestApp();
    const controllers = [...app.get(ModulesContainer).values()].flatMap((module) => [
      ...module.controllers.values(),
    ]);
    const scanner = new MetadataScanner();
    const reflector = app.get(Reflector);

    routes = controllers.flatMap(({ instance, metatype }) => {
      if (!instance || !metatype) return [];
      const prototype = Object.getPrototypeOf(instance) as Record<string, () => unknown>;
      const classGuards: unknown[] = Reflect.getMetadata(GUARDS_METADATA, metatype) ?? [];
      return scanner.getAllMethodNames(prototype).flatMap((methodName) => {
        const handler = prototype[methodName];
        const method: RequestMethod | undefined = Reflect.getMetadata(METHOD_METADATA, handler);
        if (method === undefined) return [];
        const targets = [handler, metatype];
        return [
          {
            name: `${RequestMethod[method]} ${Reflect.getMetadata(PATH_METADATA, metatype)}/${Reflect.getMetadata(PATH_METADATA, handler)} (${metatype.name}.${methodName})`,
            address: `${RequestMethod[method]} /api/${[metatype, handler].map((part) => String(Reflect.getMetadata(PATH_METADATA, part)).replace(/^\/|\/$/g, '')).filter(Boolean).join('/')}`,
            permissions: [
              ...(reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, targets) ?? []),
              ...(reflector.getAllAndOverride<string[]>(ANY_PERMISSION_KEY, targets) ?? []),
            ],
            publicReason: reflector.getAllAndOverride<string>(PUBLIC_KEY, targets),
            bodies: bodiesOf(metatype, prototype, methodName),
            uncheckedIds: uncheckedIdsOf(metatype, methodName),
            loneSizes: Object.values(argsOf(metatype, methodName)).flatMap(({ data }) => (/^(size|page|limit)$/.test(data ?? '') ? [data as string] : [])),
            guards: [...classGuards, ...(Reflect.getMetadata(GUARDS_METADATA, handler) ?? [])],
          },
        ];
      });
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('finds the routes', () => {
    expect(routes.length).toBeGreaterThan(100);
  });

  it('has no endpoint without a permission, unless it is marked as needing none', () => {
    const unguarded = routes
      .filter((route) => route.permissions.length === 0 && !route.publicReason)
      .map((route) => route.name);
    expect(unguarded).toEqual([]);
  });

  it('runs both guards on every endpoint that names a permission', () => {
    const unchecked = routes
      .filter(
        (route) =>
          route.permissions.length > 0 &&
          !(route.guards.includes(JwtAuthGuard) && route.guards.includes(PermissionsGuard)),
      )
      .map((route) => route.name);
    expect(unchecked).toEqual([]);
  });

  it('never marks an endpoint both ways', () => {
    const both = routes
      .filter((route) => route.permissions.length > 0 && route.publicReason)
      .map((route) => route.name);
    expect(both).toEqual([]);
  });

  it('checks every request body against a class with validation rules', () => {
    // An entity, Partial<T>, Record or inline type is `Object` at run time, and
    // the validation pipe lets everything through it.
    const storage = getMetadataStorage();
    const unchecked = routes
      .filter(({ bodies }) =>
        bodies.some(
          ({ field, type }) =>
            field !== undefined ||
            !type ||
            storage.getTargetValidationMetadatas(type, '', false, false).length === 0,
        ),
      )
      .map((route) => route.name);
    expect(unchecked).toEqual([]);
  });

  it('checks the form of every id in an address', () => {
    const unchecked = routes.flatMap(({ name, uncheckedIds }) => uncheckedIds.map((id) => `${name} ${id}`));
    expect(unchecked).toEqual([]);
  });

  it('reads no list size outside the shared query', () => {
    // On its own such a field is any text, with no limit.
    expect(routes.flatMap(({ name, loneSizes }) => loneSizes.map((field) => `${name} ${field}`))).toEqual([]);
  });

  it('limits every text, list and number a request can hold', () => {
    const storage = getMetadataStorage();
    // Every class with rules, also those used inside another, except the entities.
    const entities = new Set(getMetadataArgsStorage().columns.map(({ target }) => target));
    const { validationMetadatas } = storage as unknown as { validationMetadatas: Map<new () => object, unknown> };
    const classes = [...validationMetadatas.keys()].filter((type) => !entities.has(type));
    expect(classes.length).toBeGreaterThan(50);

    const unlimited = classes.flatMap((type) => {
      const fields = storage.groupByPropertyName(storage.getTargetValidationMetadatas(type, '', false, false));
      return Object.entries(fields).flatMap(([field, rules]) => {
        const names = rules.map((rule) => `${rule.name ?? rule.type}${rule.each ? '[]' : ''}`);
        const has = (...options: string[]) => options.some((option) => names.includes(option));
        const isList = has('isArray') || names.some((name) => name.endsWith('[]'));
        const isLimited = [
          'maxLength', 'isLength', 'matches', 'smallObject', 'max', 'isIn', 'isEnum', 'isUuid', 'isEmail',
          'isDateString', 'isDate', 'isBoolean', 'nestedValidation',
        ].some((name) => has(isList ? `${name}[]` : name));
        return [
          ...(isLimited || has('arrayContains') ? [] : [`${type.name}.${field}: ${names.join(' ')}`]),
          ...(isList && !has('arrayMaxSize', 'arrayContains') ? [`${type.name}.${field}: length of the list`] : []),
          ...(has('isInt', 'isNumber') && !has('min') ? [`${type.name}.${field}: lowest number`] : []),
        ];
      });
    });
    expect(unlimited).toEqual([]);
  });

  it('matches the written list of endpoints', () => {
    // Run with UPDATE_MATRIX=1 to write it again.
    const artist = SYSTEM_ROLES.find(({ name }) => name === 'ARTIST')?.permissions as string[];
    const kindOf = ({ guards, permissions }: Route) => {
      if (!guards.includes(JwtAuthGuard)) return 'Public';
      return permissions.every((permission) => artist.includes(permission)) ? 'Signed in' : 'Staff';
    };
    const kinds = routes.map((route) => ({ route, kind: kindOf(route) }));
    const text = [
      '# Every endpoint',
      '',
      'Written by `api/test/route-guards.e2e-spec.ts`. Do not edit it by hand: run that test with `UPDATE_MATRIX=1`.',
      '',
      '- **Public**: no account is needed. The reason is beside it.',
      '- **Signed in**: any artist can call it. For a record, it also has to be in a workspace of theirs: see `access-matrix.md`.',
      '- **Staff**: it needs a permission that artists do not have.',
      '',
      `${routes.length} endpoints: ${['Public', 'Signed in', 'Staff'].map((kind) => `${kinds.filter((item) => item.kind === kind).length} ${kind.toLowerCase()}`).join(', ')}.`,
      '',
      '| Endpoint | Who | Permission, or why none |',
      '|---|---|---|',
      ...kinds
        .map(({ route, kind }) => `| \`${route.address}\` | ${kind} | ${route.publicReason ?? route.permissions.map((name) => `\`${name}\``).join(', ')} |`)
        .sort((a, b) => (a.split(' ')[2] < b.split(' ')[2] ? -1 : a.split(' ')[2] > b.split(' ')[2] ? 1 : a < b ? -1 : 1)),
      '',
    ].join('\n');
    if (process.env.UPDATE_MATRIX) writeFileSync(INVENTORY, text);
    expect(readFileSync(INVENTORY, 'utf8')).toBe(text);
  });

  it('puts every permission in exactly one area of the role editor', () => {
    const grouped = PERMISSION_AREAS.flatMap((area) => area.permissions).sort();
    expect(grouped).toEqual(Object.values(PERMISSIONS).sort());
  });

  it('gives every permission to some role besides the one that holds everything', () => {
    const granted = new Set(
      SYSTEM_ROLES.flatMap((role) => (role.permissions === 'ALL' ? [] : role.permissions)),
    );
    const orphans = Object.values(PERMISSIONS).filter((permission) => !granted.has(permission));
    expect(orphans).toEqual([]);
  });
});
