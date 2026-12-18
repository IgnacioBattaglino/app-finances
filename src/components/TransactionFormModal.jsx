import { useEffect, useState } from 'react'
import {
  createTransaction,
  updateTransaction,
  deleteTransaction,
  transactionCurrency,
} from '../lib/transactions.js'
import { getAccountTransferPair, deleteAccountTransfer } from '../lib/accountTransfers.js'
import { createCategory } from '../lib/categories.js'
import { retroactiveReconciliation, getReconciliationOf, deleteReconciliation } from '../lib/liquid.js'
import { todayISO, toDecimalInput, formatByCurrency, formatDayYear } from '../lib/format.js'
import { isMovedMoney, isBalanceAdjustment } from '../lib/systemCategories.js'
import FormSheet from './FormSheet.jsx'
import { parseAmount } from '../lib/money.js'
import LiquidModal from './LiquidModal.jsx'
import BinaryChoice from './form/BinaryChoice.jsx'
import CollapsedDateField from './form/CollapsedDateField.jsx'
import FormError from './form/FormError.jsx'
import MissingHint from './form/MissingHint.jsx'
import AccountField from './form/AccountField.jsx'

function TransactionFormModal({
  open,
  initial,
  defaultKind = 'expense',
  categories = [],
  accounts = [],
  // Las de ahorro (0059): se puede gastar o cobrar desde lo guardado.
  savingsAccounts = [],
  defaultAccountId = null,
  lastReconciliations = new Map(),
  onClose,
  onSaved,
  onDeleted,
  onCategoryCreated,
  onAccountCreated,
  onReconciled,
}) {
  const [date, setDate] = useState(todayISO())
  const [kind, setKind] = useState(defaultKind)
  const [categoryId, setCategoryId] = useState('')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [accountId, setAccountId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  // Alta de categoría sin salir del formulario (mismo patrón que "+ Nuevo
  // grupo" en AssetFormModal): antes había que abandonar el gasto a medio
  // cargar, ir a Ajustes y volver a empezar.
  const [creatingCategory, setCreatingCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [categoryBusy, setCategoryBusy] = useState(false)
  const [categoryError, setCategoryError] = useState(null)
  // Nombre de la otra cuenta de la transferencia (para el mensaje de
  // borrado); null mientras carga o si no se pudo resolver.
  const [transferSibling, setTransferSibling] = useState(null)
  const [confirmDeleteTransfer, setConfirmDeleteTransfer] = useState(false)
  // El conteo que escribió este movimiento, si lo escribió uno (ver
  // getReconciliationOf). Tres estados, no dos: `undefined` mientras no se
  // sabe todavía (couldBeReconciliation es una sospecha por categoría, más
  // barata que consultar; ver abajo), el objeto una vez confirmado, y `null`
  // si se confirmó que NO es parte de ninguno — un movimiento de ahorro "de
  // afuera" comparte categoría con el reparto de un conteo pero no lo es. La
  // fila se muestra de solo lectura mientras el valor no sea `null` (ver el
  // render): así nunca hay una ventana donde se pueda editar un movimiento
  // que después resulta ser parte de un conteo.
  const [reconciliation, setReconciliation] = useState(undefined)
  // Abre "Contar mi plata" ENCIMA de este formulario, sin cerrarlo: quien
  // llega acá viene de editar algo y puede no haberlo guardado todavía, así
  // que navegar a /plata perdería ese cambio. Apilar el sheet (ver el render,
  // mismo z-50 de FormSheet, apilado por orden en el DOM) deja este formulario
  // intacto atrás y a la vista apenas se cierra el de contar.
  const [reconcileOpen, setReconcileOpen] = useState(false)

  const editing = Boolean(initial?.id)
  const isTransferPart = Boolean(initial?.transfer_id)
  // La entrada de un préstamo (0059): la escribe la deuda y se edita desde ahí.
  const isDebtInflow = editing && Boolean(initial?.debt_id)
  const allAccounts = [...accounts, ...savingsAccounts.filter((s) => !accounts.some((a) => a.id === s.id))]
  // Un movimiento PUEDE venir de un conteo solo si lleva una de sus dos
  // categorías y no es una pata de transferencia (que comparte la categoría
  // del reparto). Se filtra acá para no consultar en cada gasto común.
  const couldBeReconciliation =
    editing &&
    !isTransferPart &&
    !isDebtInflow &&
    (isBalanceAdjustment(initial?.category) || isMovedMoney(initial?.category))

  useEffect(() => {
    if (!open) return
    setDate(initial?.date ?? todayISO())
    setKind(initial?.kind ?? defaultKind)
    setCategoryId(initial?.category_id ?? '')
    setDescription(initial?.description ?? '')
    setAmount(initial ? toDecimalInput(Number(initial.amount)) : '')
    // Editando manda lo que tiene la fila, incluso si es null: guardar sin
    // tocar nada tiene que dejar el movimiento idéntico, no mudarlo a la
    // cuenta por defecto. Creando, la cuenta por defecto ya viene elegida.
    setAccountId(initial ? (initial.account_id ?? null) : defaultAccountId)
    setError(null)
    setConfirmDelete(false)
    setBusy(false)
    setCreatingCategory(false)
    setNewCategoryName('')
    setCategoryError(null)
    setTransferSibling(null)
    setConfirmDeleteTransfer(false)
    setReconciliation(undefined)
    setReconcileOpen(false)
  }, [open, initial, defaultKind, defaultAccountId])

  // Mientras esto no resuelve, la fila se muestra de solo lectura si
  // `couldBeReconciliation` sospecha que hace falta (ver el render) — así que
  // acá SÍ hace falta avisar si falla, a diferencia de otros datos
  // complementarios del formulario: sin resolver, la fila quedaría de solo
  // lectura para siempre en vez de caer a "no es parte de ninguno".
  useEffect(() => {
    if (!open || !couldBeReconciliation) return
    let cancelled = false
    getReconciliationOf(initial.id)
      .then((found) => {
        if (!cancelled) setReconciliation(found)
      })
      .catch((e) => {
        if (!cancelled) setError({ message: 'No se pudo confirmar si esto es parte de un conteo.', detail: e })
      })
    return () => {
      cancelled = true
    }
  }, [open, initial, couldBeReconciliation])

  // Una pata de transferencia (migración 0040) no se edita sola: solo hace
  // falta el nombre de la otra cuenta, para el mensaje de la confirmación de
  // borrado. Mismo patrón que ContributionFormModal con getTransferPair.
  useEffect(() => {
    if (!open || !initial?.transfer_id) return
    let cancelled = false
    getAccountTransferPair(initial.transfer_id).then((rows) => {
      if (cancelled) return
      const sibling = rows.find((r) => r.id !== initial.id)
      if (sibling?.account?.name) setTransferSibling(sibling.account.name)
    })
    return () => {
      cancelled = true
    }
  }, [open, initial])

  if (!open) return null

  // Aviso no bloqueante: esta fila cae en o antes de la última vez que se
  // contó SU cuenta. Se calcula acá (antes del branch de transferencia) para
  // que valga en los dos renders — editar o borrar un movimiento corre el
  // saldo igual, sea una pata de transferencia o no.
  const retro = editing
    ? retroactiveReconciliation(lastReconciliations, accountId, date)
    : null
  const retroAccountName = allAccounts.find((a) => a.id === accountId)?.name ?? 'esta cuenta'
  const retroNotice = retro && (
    <div className="notice space-y-1.5 text-[13px]">
      <p>
        Esta operación es anterior a la última vez que contaste {retroAccountName} (el{' '}
        {formatDayYear(retro.date)}). Modificarla puede correr el saldo actual de esa cuenta.
      </p>
      <button
        type="button"
        onClick={() => setReconcileOpen(true)}
        className="font-semibold text-accent-ink underline"
      >
        Contarla de nuevo ahora
      </button>
    </div>
  )
  // Se define una sola vez y se reutiliza en los tres finales posibles del
  // componente (transferencia, conteo de solo lectura, formulario normal):
  // LiquidModal ya devuelve null si no está abierto, así que apilarlo siempre
  // no cuesta nada.
  const reconcileModal = (
    <LiquidModal
      open={reconcileOpen}
      onClose={() => setReconcileOpen(false)}
      onSaved={() => {
        setReconcileOpen(false)
        onReconciled?.()
      }}
    />
  )

  // Lo que este movimiento es en realidad: una de las cosas que escribió un
  // conteo, y que no se sostienen por separado (ver ADR-016). Se dice antes de
  // tocar nada. Movida acá arriba (antes vivía después del branch de
  // transferencia) porque ahora también la usa el branch de solo lectura de
  // un conteo, más abajo.
  const reconciliationNotice = reconciliation && (
    <p className="rounded-[16px] bg-mist px-4 py-3 text-[13px] text-ink-soft">
      Esto lo escribió «Contar mi plata» el {formatDayYear(reconciliation.date)}
      {reconciliation.movements > 1
        ? `, junto con ${reconciliation.movements - 1} ${
            reconciliation.movements === 2 ? 'movimiento más' : 'movimientos más'
          }. Se sostienen entre sí, así que se borran juntos.`
        : '.'}
    </p>
  )

  async function handleDeleteTransfer() {
    setBusy(true)
    setError(null)
    try {
      await deleteAccountTransfer(initial.transfer_id)
      onDeleted?.(initial.id)
    } catch (e) {
      setError({ message: 'No se pudo eliminar la transferencia.', detail: e })
      setBusy(false)
    }
  }

  // Una pata de transferencia entre cuentas se muestra de solo lectura:
  // editarla por separado descuadraría la otra mitad (el monto de cada lado
  // es el que efectivamente entró o salió, y las dos van juntas). Para
  // corregirla hay que borrar la transferencia entera (las dos patas,
  // atómico) y volver a cargarla. Mismo criterio que ContributionFormModal
  // con isTransferPart.
  // La entrada de un préstamo: de solo lectura, como una pata de
  // transferencia. Cambiarla acá descuadraría la deuda que la registró.
  if (isDebtInflow) {
    return (
      <FormSheet title="Entrada de un préstamo" onClose={onClose}>
        <div className="space-y-3">
          <div className="list">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[15px] text-ink-soft">Monto</span>
              <span className="font-money text-[15px]">
                {formatByCurrency(initial.currency, Number(initial.amount))}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[15px] text-ink-soft">Fecha</span>
              <span className="text-[17px]">{formatDayYear(initial.date)}</span>
            </div>
          </div>
          <p className="rounded-[16px] bg-mist px-4 py-3 text-[13px] text-ink-soft">
            La plata que te prestaron, que entró a esta cuenta. No es un ingreso: suma al renglón
            Deudas. Se cambia o se quita desde la deuda, en Compromisos.
          </p>
        </div>
      </FormSheet>
    )
  }

  if (isTransferPart) {
    return (
      <>
      <FormSheet
        title={initial.kind === 'expense' ? 'Transferencia enviada' : 'Transferencia recibida'}
        onClose={onClose}
      >
        <div className="space-y-3">
          <div className="list">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[15px] text-ink-soft">Monto</span>
              <span className="font-money text-[15px]">
                {formatByCurrency(initial.currency, Number(initial.amount))}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[15px] text-ink-soft">Fecha</span>
              <span className="text-[17px]">{formatDayYear(initial.date)}</span>
            </div>
          </div>

          <p className="rounded-[16px] bg-mist px-4 py-3 text-[13px] text-ink-soft">
            {transferSibling
              ? `Parte de una transferencia con «${transferSibling}». `
              : 'Parte de una transferencia. '}
            No se puede editar: para corregirla, borrala y volvé a cargarla.
          </p>

          <FormError message={error?.message} detail={error?.detail} />

          {confirmDeleteTransfer ? (
            <div className="space-y-2">
              {retroNotice}
              <div className="flex items-center justify-between notice text-[15px]">
                <span className="text-clay">
                  ¿Eliminar esta transferencia? Se borran las dos partes
                  {transferSibling ? `: esta operación y la de «${transferSibling}»` : ''}. Es
                  permanente.
                </span>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteTransfer(false)}
                    disabled={busy}
                    className="text-ink-soft"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteTransfer}
                    disabled={busy}
                    className="font-semibold text-clay disabled:opacity-50"
                  >
                    Sí, eliminar
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteTransfer(true)}
              disabled={busy}
              className="w-full rounded-[16px] bg-clay/10 px-4 py-3.5 text-[17px] font-semibold text-clay transition active:bg-mist"
            >
              Eliminar transferencia
            </button>
          )}
        </div>
      </FormSheet>
      {reconcileModal}
      </>
    )
  }

  // Un "Ajuste de saldo" o un "Reparto entre cuentas": lo escribió un conteo
  // y sus piezas no se sostienen por separado, igual que las dos patas de una
  // transferencia (ver deleteReconciliation). Se muestra de solo lectura,
  // mismo patrón que el branch de arriba: se explica qué es y el único camino
  // es borrar el conteo entero.
  //
  // La condición es `!== null` y no la sospecha `couldBeReconciliation` sola:
  // mientras `reconciliation` no resolvió (`undefined`) ya se entra acá para
  // no dejar ni un instante en que se vea el formulario editable de siempre
  // con la categoría vacía y Guardar habilitado (el bug de la sección 5.2).
  // Si al resolver resulta que NO es parte de ningún conteo (un movimiento de
  // ahorro "de afuera", que comparte categoría con el reparto pero es una
  // fila real y editable) se sigue de largo al formulario normal.
  if (couldBeReconciliation && reconciliation !== null) {
    const loaded = Boolean(reconciliation)
    return (
      <>
      <FormSheet
        title={initial.category?.name ?? (initial.kind === 'expense' ? 'Gasto' : 'Ingreso')}
        onClose={onClose}
      >
        <div className="space-y-3">
          <div className="list">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[15px] text-ink-soft">Monto</span>
              <span className="font-money text-[15px]">
                {formatByCurrency(initial.currency, Number(initial.amount))}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[15px] text-ink-soft">Fecha</span>
              <span className="text-[17px]">{formatDayYear(initial.date)}</span>
            </div>
          </div>

          {loaded ? (
            reconciliationNotice
          ) : (
            <p className="rounded-[16px] bg-mist px-4 py-3 text-[13px] text-ink-soft">
              Confirmando si es parte de un conteo…
            </p>
          )}

          {!confirmDelete && retroNotice}
          <FormError message={error?.message} detail={error?.detail} />

          {confirmDelete ? (
            <div className="space-y-2">
              {retroNotice}
              <div className="flex items-center justify-between notice text-[15px]">
                <span className="text-clay">
                  {`¿Eliminar este conteo? Se ${
                    reconciliation.movements === 1
                      ? 'borra el movimiento que escribió'
                      : `borran los ${reconciliation.movements} movimientos que escribió`
                  } y el registro de lo que declaraste. Es permanente. Tus saldos vuelven a lo que la app calculaba antes de contar: volvé a contar tu plata para acomodarlos.`}
                </span>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    disabled={busy}
                    className="text-ink-soft"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={busy}
                    className="font-semibold text-clay disabled:opacity-50"
                  >
                    Sí, eliminar
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              disabled={busy || !loaded}
              className="w-full rounded-[16px] bg-clay/10 px-4 py-3.5 text-[17px] font-semibold text-clay transition active:bg-mist disabled:opacity-50"
            >
              Eliminar el conteo
            </button>
          )}
        </div>
      </FormSheet>
      {reconcileModal}
      </>
    )
  }

  const kindCategories = categories.filter((cat) => cat.kind === kind && !cat.is_system)
  const amountValue = parseAmount(amount)
  // La moneda sale de la cuenta elegida y se guarda en la fila (ver
  // transactionCurrency). Acá además se muestra: el símbolo del campo de monto
  // es lo que le dice al usuario en qué está cargando, sin agregar un selector
  // de moneda que sería una segunda forma de decir lo mismo — y que dejaría
  // elegir una moneda distinta de la de la cuenta, que no es una operación que
  // la app sepa registrar.
  const currency = transactionCurrency({ initial, accountId, accounts: allAccounts })
  const missing = []
  if (!(amountValue > 0)) missing.push('monto')
  if (!categoryId) missing.push('categoría')
  if (!accountId) missing.push('cuenta')
  if (!date) missing.push('fecha')
  const valid = missing.length === 0
  // Editando, pasar el movimiento a una cuenta de otra moneda: el número que
  // estaba escrito quería decir otra cosa. Mismo criterio que ConfirmChargeModal.
  const originalCurrency = initial?.currency ?? 'ARS'
  const currencyChanged = editing && currency !== originalCurrency

  // Cambiar a una cuenta de otra moneda VACÍA el monto, no lo reinterpreta:
  // "50.000" son pesos o dólares según el símbolo de al lado. La base además
  // rechaza el cambio de moneda si no llega explícito (0050, regla D).
  function changeAccount(next) {
    if (editing && transactionCurrency({ initial, accountId: next, accounts: allAccounts }) !== currency) setAmount('')
    setAccountId(next)
  }

  function changeKind(next) {
    setKind(next)
    // La categoría elegida deja de valer si es del otro tipo
    const stillValid = categories.some((c) => c.id === categoryId && c.kind === next)
    if (!stillValid) setCategoryId('')
    // El alta a medio escribir era para el otro tipo: se cancela en vez de
    // crear un "Nafta" de ingreso porque quedó el input abierto.
    setCreatingCategory(false)
    setNewCategoryName('')
    setCategoryError(null)
  }

  // La categoría nace con el tipo del movimiento que se está cargando y queda
  // elegida: el usuario escribió el nombre para usarla ahora, no para tener
  // que buscarla en el selector después de crearla.
  async function handleCreateCategory() {
    const trimmed = newCategoryName.trim()
    if (!trimmed || categoryBusy) return
    setCategoryBusy(true)
    setCategoryError(null)
    try {
      const created = await createCategory(trimmed, kind)
      onCategoryCreated?.(created)
      setCategoryId(created.id)
      setCreatingCategory(false)
      setNewCategoryName('')
    } catch (e) {
      setCategoryError({ message: 'No se pudo crear la categoría.', detail: e })
    } finally {
      setCategoryBusy(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!valid || busy) return
    setBusy(true)
    setError(null)
    const fields = { date, kind, categoryId, description, amount: amountValue, currency, accountId }
    try {
      const saved = editing
        ? await updateTransaction(initial.id, fields)
        : await createTransaction(fields)
      onSaved(saved)
    } catch (e) {
      setError({ message: 'No se pudo guardar el movimiento.', detail: e })
      setBusy(false)
    }
  }

  async function handleDelete() {
    setBusy(true)
    setError(null)
    try {
      // Un movimiento de un conteo no se borra solo: se lleva su conteo
      // entero, de una (ver deleteReconciliation). Borrarlo suelto lo
      // rechazaría la base --la fila de liquid_reconciliations lo
      // referencia-- y, peor, dejaría a los demás movimientos del conteo
      // moviendo plata por algo que ya no existe.
      if (reconciliation) await deleteReconciliation(initial.id)
      else await deleteTransaction(initial.id)
      onDeleted?.(initial.id)
    } catch (e) {
      setError({
        message: reconciliation ? 'No se pudo eliminar el conteo.' : 'No se pudo eliminar el movimiento.',
        detail: e,
      })
      setBusy(false)
    }
  }

  return (
    <>
    <FormSheet
      title={editing ? 'Editar movimiento' : 'Nuevo movimiento'}
      onClose={onClose}
      startExpanded
      action={
        <button
          type="submit"
          form="transaction-form"
          disabled={!valid || busy}
          className="text-[15px] font-semibold text-accent-ink disabled:opacity-40"
        >
          {busy ? 'Guardando…' : 'Guardar'}
        </button>
      }
    >
      <form id="transaction-form" onSubmit={handleSubmit} className="space-y-3">
          <BinaryChoice
            options={[
              { value: 'expense', label: 'Gasto' },
              { value: 'income', label: 'Ingreso' },
            ]}
            value={kind}
            onChange={changeKind}
          />

          <div className="list">
            <label className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-[17px]">Monto</span>
              <div className="flex items-center gap-1">
                <span className="text-[15px] text-ink-soft">{currency === 'USD' ? 'US$' : '$'}</span>
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  inputMode="decimal"
                  placeholder="0"
                  required
                  autoFocus
                  className="font-money w-32 bg-transparent text-right text-[17px] outline-none placeholder:text-ink-faint"
                />
              </div>
            </label>
            <div className="px-4 py-3">
              <label className="flex items-center justify-between gap-3">
                <span className="text-[17px]">Categoría</span>
                {/* El orden de las opciones es el que el usuario arrastró en
                    Ajustes (categories viene ordenado por position), no el
                    alfabético: acá es donde se elige una decenas de veces. */}
                <select
                  value={creatingCategory ? '__new__' : categoryId}
                  onChange={(e) => {
                    const value = e.target.value
                    if (value === '__new__') {
                      setCreatingCategory(true)
                      setCategoryError(null)
                      return
                    }
                    setCreatingCategory(false)
                    setCategoryId(value)
                  }}
                  required={!creatingCategory}
                  className="max-w-[55%] bg-transparent text-right text-[17px] outline-none"
                >
                  <option value="" disabled>
                    Elegir…
                  </option>
                  {kindCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                  <option value="__new__">+ Nueva categoría</option>
                </select>
              </label>

              {creatingCategory && (
                <div className="mt-2.5 space-y-2.5">
                  <input
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        // Enter acá crearía el movimiento entero con el submit
                        // del form de arriba, todavía sin categoría elegida.
                        e.preventDefault()
                        handleCreateCategory()
                      }
                      if (e.key === 'Escape') {
                        setCreatingCategory(false)
                        setNewCategoryName('')
                      }
                    }}
                    placeholder={kind === 'expense' ? 'ej: Comida, Transporte' : 'ej: Sueldo, Freelance'}
                    autoFocus
                    disabled={categoryBusy}
                    className="w-full rounded-[10px] bg-mist px-3 py-2 text-[17px] outline-none placeholder:text-ink-faint"
                  />
                  <FormError message={categoryError?.message} detail={categoryError?.detail} />
                  <div className="flex items-center justify-end gap-4 text-[15px]">
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingCategory(false)
                        setNewCategoryName('')
                        setCategoryError(null)
                      }}
                      disabled={categoryBusy}
                      className="text-ink-soft"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateCategory}
                      disabled={categoryBusy || !newCategoryName.trim()}
                      className="font-semibold text-accent-ink disabled:opacity-50"
                    >
                      Crear
                    </button>
                  </div>
                </div>
              )}
            </div>
            {/* Todo gasto o ingreso mueve el disponible, así que la cuenta se
                pregunta siempre — a diferencia de un aporte o un pago de
                deuda, que pueden no tocarlo. */}
            <AccountField
              accounts={accounts}
              savingsAccounts={savingsAccounts}
              value={accountId}
              onChange={changeAccount}
              label={kind === 'income' ? '¿A qué cuenta?' : '¿De qué cuenta?'}
              onAccountCreated={onAccountCreated}
            />
            <CollapsedDateField value={date} onChange={setDate} />
            <div className="px-4 py-3">
              <label className="flex items-center justify-between gap-3">
                <span className="text-[17px]">Descripción</span>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Opcional — ej: super, alquiler"
                  className="min-w-0 flex-1 bg-transparent text-right text-[17px] outline-none placeholder:text-ink-faint"
                />
              </label>
              <p className="mt-1.5 text-[13px] text-ink-soft">
                Se ve en la lista, al lado de la categoría.
              </p>
            </div>
          </div>

          {/* Acá `reconciliation` nunca llega a valer algo: un movimiento que
              podía venir de un conteo (couldBeReconciliation) se muestra de
              solo lectura más arriba mientras eso no se descarta. Si el
              formulario editable de siempre se está mostrando es porque ya se
              descartó, o porque nunca hizo falta preguntarlo. */}
          {currencyChanged && (
            <div className="notice text-[13px]">
              Esta cuenta está en {currency} y el movimiento estaba en {originalCurrency}. Escribí de
              nuevo el monto, en {currency}: la app no convierte monedas por su cuenta.
            </div>
          )}
          {!confirmDelete && retroNotice}
          <FormError message={error?.message} detail={error?.detail} />
          <MissingHint missing={missing} />

          {editing &&
            (confirmDelete ? (
              <div className="space-y-2">
                {retroNotice}
                <div className="flex items-center justify-between notice text-[15px]">
                  <span className="text-clay">¿Eliminar este movimiento? Es permanente.</span>
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      disabled={busy}
                      className="text-ink-soft"
                    >
                      No
                    </button>
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={busy}
                      className="font-semibold text-clay disabled:opacity-50"
                    >
                      Sí, eliminar
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                disabled={busy}
                className="w-full rounded-[16px] bg-clay/10 px-4 py-3.5 text-[17px] font-semibold text-clay transition active:bg-mist"
              >
                Eliminar movimiento
              </button>
            ))}
      </form>
    </FormSheet>
    {reconcileModal}
    </>
  )
}

export default TransactionFormModal
