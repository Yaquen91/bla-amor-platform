import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PrismaClient } from './generated/prisma/client.js';

export const staffRoles = [
  'administrator',
  'pos',
  'control',
  'cashier',
  'stock',
] as const;
export type StaffRole = (typeof staffRoles)[number];

export const profileFields = {
  id: true,
  name: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  blocked: true,
  createdAt: true,
} as const;

export function profileInput(body: Record<string, unknown>, creating: boolean) {
  const text = (key: string) =>
    typeof body[key] === 'string' ? body[key].trim() : '';
  const firstName = text('firstName');
  const lastName = text('lastName');
  const email = text('email').toLowerCase();
  const role = staffRoles.find((candidate) => candidate === body.role);
  const password = body.password ?? '';
  if (
    !firstName ||
    !lastName ||
    firstName.length > 80 ||
    lastName.length > 80 ||
    !/^[^@\s]+@example\.test$/.test(email) ||
    email.length > 160 ||
    !role
  ) {
    throw new BadRequestException(
      'Ingresá nombre, apellido, rol y un correo ficticio @example.test.',
    );
  }
  if (
    typeof password !== 'string' ||
    ((creating || password) && (password.length < 12 || password.length > 128))
  ) {
    throw new BadRequestException(
      'La contraseña debe tener entre 12 y 128 caracteres.',
    );
  }
  return {
    profile: {
      firstName,
      lastName,
      name: firstName + ' ' + lastName,
      email,
      role,
    },
    password,
  };
}

export async function writeStaff(
  db: PrismaClient,
  actorId: string,
  id: string | undefined,
  change:
    | { profile: ReturnType<typeof profileInput>['profile']; hash?: string }
    | { blocked: boolean }
    | { remove: true },
) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(98341)`;
    const actor = await tx.user.findFirst({
      where: {
        id: actorId,
        role: 'administrator',
        blocked: false,
        deletedAt: null,
      },
    });
    if (!actor) throw new ForbiddenException();
    const ownerEmail =
      process.env.DEMO_DELIVERY_OWNER_EMAIL?.trim().toLowerCase();
    const protectedEmails = [
      ownerEmail,

      ...(process.env.DEMO_DELIVERY_DELEGATE_EMAILS ?? '')
        .split(',')
        .map((email) => email.trim().toLowerCase()),
    ].filter(Boolean);
    const target = id
      ? await tx.user.findFirst({ where: { id, deletedAt: null } })
      : null;
    if (id && !target)
      throw new NotFoundException('El perfil ya no está disponible.');
    const stockOwnerEmail =
      process.env.CATALOG_STOCK_OWNER_EMAIL?.trim().toLowerCase();
    const affectedEmails = [
      target?.email,
      'profile' in change ? change.profile.email : undefined,
    ];
    const affectsDelivery = affectedEmails.some(
      (email) => email && protectedEmails.includes(email),
    );
    const affectsStockOwner =
      stockOwnerEmail && affectedEmails.includes(stockOwnerEmail);
    if (
      (affectsDelivery && actor.email !== ownerEmail) ||
      (affectsStockOwner && actor.email !== stockOwnerEmail)
    ) {
      throw new ForbiddenException(
        'Solo la cuenta dueña puede gestionar ese perfil.',
      );
    }
    if ('profile' in change) {
      const owner = await tx.user.findUnique({
        where: { email: change.profile.email },
      });
      if (owner && owner.id !== id)
        throw new ConflictException('Ese correo ya está registrado.');
    }
    if (!id) {
      if (!('profile' in change) || !change.hash)
        throw new BadRequestException();
      const userId = randomUUID();
      return tx.user.create({
        data: {
          id: userId,
          ...change.profile,
          accounts: {
            create: {
              id: randomUUID(),
              accountId: userId,
              providerId: 'credential',
              password: change.hash,
            },
          },
        },
        select: profileFields,
      });
    }

    if (!target)
      throw new NotFoundException('El perfil ya no está disponible.');
    if (
      id === actorId &&
      (!('profile' in change) || change.profile.role !== 'administrator')
    ) {
      throw new ForbiddenException(
        'Tu propia cuenta debe conservar acceso administrativo.',
      );
    }
    const data =
      'profile' in change
        ? change.profile
        : 'remove' in change
          ? { blocked: true, deletedAt: new Date() }
          : { blocked: change.blocked };
    const updated = await tx.user.update({
      where: { id },
      data,
      select: profileFields,
    });
    if ('profile' in change && change.hash) {
      const result = await tx.account.updateMany({
        where: { userId: id, providerId: 'credential' },
        data: { password: change.hash },
      });
      if (result.count !== 1)
        throw new ConflictException(
          'El perfil no tiene una credencial local válida.',
        );
    }
    if (
      !('profile' in change) ||
      change.hash ||
      target.email !== updated.email ||
      target.role !== updated.role
    ) {
      await tx.session.deleteMany({ where: { userId: id } });
    }
    return updated;
  });
}
