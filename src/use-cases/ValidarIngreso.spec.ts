// CU11 – Validar QR de ingreso: reglas del caso de uso ValidarIngreso (punto de servicio de la caja).
import { Reserva } from '../entities/Reserva';
import { ReservaRepo } from './ports';
import { ValidarIngresoUseCase } from './ValidarIngreso';

class ReservasEnMemoria extends ReservaRepo {
  datos: Reserva[] = [];
  guardadas = 0;
  async save(r: Reserva) { this.guardadas++; this.datos = this.datos.filter(x => x.id !== r.id).concat(r); return r; }
  async findById(id: string) { return this.datos.find(r => r.id === id) ?? null; }
  async findByEstudiante(id: string) { return this.datos.filter(r => r.estudianteId === id); }
  async listarTodas() { return this.datos; }
}

const qrDe = (reservaId: string) => Buffer.from(JSON.stringify({ reservaId }), 'utf-8').toString('base64');
const reserva = (id: string, estado: Reserva['estado']) =>
  new Reserva(id, 'est-1', 'menu-1', 'plato-1', new Date('2026-12-01'), 'ALMUERZO' as any, estado, estado === 'pendiente' ? undefined : qrDe(id));

describe('CU11 ValidarIngreso', () => {
  let repo: ReservasEnMemoria;
  let validar: ValidarIngresoUseCase;
  beforeEach(() => { repo = new ReservasEnMemoria(); validar = new ValidarIngresoUseCase(repo); });

  it('un QR de una reserva confirmada se acepta y la reserva queda consumida', async () => {
    repo.datos.push(reserva('r-1', 'confirmada'));
    expect(await validar.execute(qrDe('r-1'))).toEqual({ ok: true, reservaId: 'r-1' });
    expect((await repo.findById('r-1'))!.estado).toBe('consumida');
    expect(repo.guardadas).toBe(1);
  });

  it('el mismo QR no se puede usar dos veces', async () => {
    repo.datos.push(reserva('r-1', 'confirmada'));
    await validar.execute(qrDe('r-1'));
    expect(await validar.execute(qrDe('r-1'))).toEqual({ ok: false, motivo: 'estado=consumida' });
  });

  it('una reserva pendiente o cancelada no da ingreso y no se modifica', async () => {
    repo.datos.push(reserva('r-p', 'pendiente'), reserva('r-c', 'cancelada'));
    expect(await validar.execute(qrDe('r-p'))).toEqual({ ok: false, motivo: 'estado=pendiente' });
    expect(await validar.execute(qrDe('r-c'))).toEqual({ ok: false, motivo: 'estado=cancelada' });
    expect(repo.guardadas).toBe(0);
  });

  it('un QR de una reserva que no existe se rechaza', async () => {
    expect(await validar.execute(qrDe('no-existe'))).toEqual({ ok: false, motivo: 'reserva no existe' });
  });

  it('un QR ilegible se rechaza como inválido', async () => {
    expect(await validar.execute('esto no es base64 de un JSON')).toEqual({ ok: false, motivo: 'QR inválido' });
  });
});
