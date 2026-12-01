import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { revalidateTesterPages } from '@/lib/testerData';
import { activationProblem, parseTesterSetInput } from '@/lib/testerSetInput';

// PATCH /api/admin/tester-sets/:id — any of the set's fields.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const input = parseTesterSetInput(await request.json());
    if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 });

    const current = await prisma.testerSet.findUnique({ where: { id } });
    if (!current) return NextResponse.json({ error: 'Set not found.' }, { status: 404 });

    const next = { ...current, ...input };
    if (next.isActive) {
      const problem = activationProblem(next);
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    }

    const set = await prisma.testerSet.update({ where: { id }, data: input });
    revalidateTesterPages();
    return NextResponse.json(set);
  } catch (error) {
    console.error('Admin tester set PATCH error:', error);
    return NextResponse.json({ error: 'Failed to save the set.' }, { status: 500 });
  }
}

// DELETE /api/admin/tester-sets/:id — orders keep their own copy of the set (Order.extraItems).
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await prisma.testerSet.delete({ where: { id } });
    revalidateTesterPages();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Admin tester set DELETE error:', error);
    return NextResponse.json({ error: 'Failed to delete the set.' }, { status: 500 });
  }
}
