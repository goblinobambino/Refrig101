/**
 * SAMPLE entries. Written by AI from general knowledge to show the structure working. No source stands behind them.
 * Rules for this file, held by tests/content.test.ts:
 *   - no numbers (only refrigerant names carry digits), no settings, no steps to follow for hazardous work
 *   - a fact with no source is "insufficient"; reasoning and possible causes are "unverified"
 *   - safety text sends the reader to the site's procedures, the manufacturer and the governing code
 */
import type {FieldId, PackBlock, PackEntry, PackSource} from '../../db/types';

const NOTE = 'Sample text, no source attached';
/** States how something is. Needs a source, and has none yet. */
const fact = (field: FieldId, body: string): PackBlock => ({field, claim: 'fact', body, status: 'insufficient', statusNote: NOTE});
/** Engineering reasoning. */
const reason = (field: FieldId, body: string): PackBlock => ({field, claim: 'explanation', body, status: 'unverified', statusNote: NOTE});
/** A possible cause. It has to be tested on the equipment. */
const maybe = (field: FieldId, body: string): PackBlock => ({field, claim: 'hypothesis', body, status: 'unverified', statusNote: NOTE});
/** Names the hazard, then points to the documents that govern the work. Never says how to do it. */
const safety = (hazard: string): PackBlock => reason('safety', `${hazard} This page is not a work procedure. Follow the site's procedures, the manufacturer's instructions and the governing code.`);
const noValues = (what: string): PackBlock => fact('values', `No values are given here. ${what}`);

type Draft = Omit<PackEntry, 'sample' | 'revisions'>;
const sample = (e: Draft): PackEntry => ({...e, sample: true, revisions: [{date: '2026-12-31', change: 'Sample text added.'}]});

export const sources: PackSource[] = [];

export const entries: PackEntry[] = [
  // ---------- systems ----------
  sample({
    id: 'liquid-recirculation', kind: 'topic', section: 'systems', category: 'sys-feed', title: 'Liquid recirculation (pumped overfeed)',
    summary: 'More liquid is sent to the evaporators than they boil off. The extra liquid comes back to a vessel with the vapour.',
    keywords: 'recirc recirculated overfeed liquid overfeed pumped liquid pump package recirculator LPR low pressure receiver wet return wet suction circulating rate',
    refrigerants: ['r-717', 'r-744'], applies: [{equipmentType: 'recirculator'}, {equipmentType: 'refrigerant-pump'}, {equipmentType: 'evaporator'}],
    media: [{kind: 'sketch', target: 'slope', caption: 'Pipe fall, general sketch. The wet return is normally run so liquid can drain back toward the vessel.'}],
    blocks: [
      fact('description', 'A low-pressure receiver holds cold liquid. A pump, or gas pressure on some older systems, sends that liquid to the evaporators. A mix of vapour and leftover liquid returns to the same vessel.'),
      reason('purpose', 'It keeps the inside of the evaporator tubes wet from end to end and keeps liquid away from the compressors.'),
      reason('principle', 'Only part of the liquid boils in the evaporator. The rest carries on through the tubes and back down the wet return. In the vessel the flow slows, the liquid drops out and the compressors draw vapour from the top.'),
      reason('engineering', 'Boiling liquid on a wet tube wall takes up heat far better than dry vapour does. Feeding extra liquid avoids the dry section that a coil has when all the liquid is boiled off before the outlet. The cost is a larger liquid charge, a pump, and a return line that has to carry liquid and vapour together.'),
      reason('why', 'The vessel sits above the pumps so there is liquid height over the pump inlet. The return line falls toward the vessel so liquid does not collect in low spots.'),
      reason('interactions', 'The vessel level moves as evaporators start, stop and defrost, because liquid shifts between the coils and the vessel. A fast drop in suction pressure can make the liquid in the vessel and pump inlet boil.'),
      maybe('failures', 'Poor feed at the far evaporators may come from hand expansion valves that are out of balance, a plugged strainer, a pump losing its prime, or oil collecting in the coils.'),
      safety('Cold liquid refrigerant can be trapped between closed valves, where it can build dangerous pressure as it warms. Ammonia is toxic, and a CO2 release can displace the air in a room.'),
    ],
  }),
  sample({
    id: 'two-stage-compression', kind: 'topic', section: 'systems', category: 'sys-staging', title: 'Two-stage compression',
    summary: 'The pressure is raised in two steps with cooling in between. Common where a low-temperature load is a long way below condensing temperature.',
    keywords: 'two stage 2 stage compound booster low stage high stage intercooler intercooling interstage intermediate pressure low temp freezer',
    refrigerants: ['r-717'], applies: [{equipmentType: 'screw-compressor'}, {equipmentType: 'reciprocating-compressor'}, {equipmentType: 'intercooler'}],
    blocks: [
      fact('description', 'A low-stage (booster) compressor lifts vapour from the low-temperature suction to an intermediate pressure. A high-stage compressor takes it from there to condensing pressure. An intercooler usually sits between them.'),
      reason('purpose', 'It lets a plant hold low temperatures without asking one compressor to do the whole lift.'),
      reason('principle', 'Booster discharge gas gives up its superheat in the intercooler by boiling some liquid. On many systems the intercooler also cools the liquid going to the low-temperature side, so less of it flashes when its pressure drops.'),
      reason('engineering', 'As the ratio of discharge to suction pressure rises, discharge gas gets hotter and the compressor moves less gas for its size. Splitting the lift lowers the ratio across each stage. Ammonia discharge gas runs hot compared with many other refrigerants, so staging has long been used with it.'),
      reason('why', 'The intercooler is also a handy place to serve loads that need the intermediate temperature. A single screw compressor with an economizer port can gain part of the same benefit.'),
      reason('interactions', 'The high stage has to handle the low-temperature load, the booster motor heat and any intermediate-temperature load. If the high stage falls behind, intermediate pressure rises and the boosters work harder.'),
      reason('readings', 'Readings worth trending are suction, intermediate and discharge pressure, discharge temperature of each stage, and intercooler level. Compare them with the plant design data and the log from a day when the plant ran well.'),
      noValues('Intermediate pressure and temperature limits come from the plant design data and the compressor maker.'),
      safety('A high intercooler level can send liquid to the high-stage compressor and wreck it. Level shutdowns must stay in service.'),
    ],
  }),
  sample({
    id: 'gravity-vs-pumped-feed', kind: 'topic', section: 'systems', category: 'sys-feed', title: 'Gravity flooded feed compared with pumped feed',
    summary: 'Both keep the evaporator wet. One uses the weight of liquid in a surge drum, the other uses a pump and a shared vessel.',
    keywords: 'flooded evaporator surge drum accumulator thermosiphon static head gravity feed recirculated overfeed DX direct expansion',
    refrigerants: ['r-717'], applies: [{equipmentType: 'evaporator'}, {equipmentType: 'accumulator'}, {equipmentType: 'plate-heat-exchanger'}],
    blocks: [
      fact('description', 'With gravity feed, a surge drum above the evaporator feeds liquid down a drop leg into the bottom of the coil. With pumped feed, a central vessel and pump serve many evaporators.'),
      reason('principle', 'In a gravity unit, the liquid in the drop leg is heavier than the boiling mix in the evaporator. That difference in weight drives the flow, so no pump is needed.'),
      reason('engineering', 'The height of liquid that drives the flow also adds pressure at the bottom of the evaporator, so the liquid there boils at a slightly warmer temperature. The effect matters more at low temperatures, where a small change in pressure means a larger change in boiling temperature.'),
      reason('why', 'Gravity feed suits a few evaporators or a chiller with its own drum. Pumped feed suits many evaporators spread over a building, because the drums, level controls and oil draining points are gathered in one machine room.'),
      reason('interactions', 'Each gravity unit has its own level control and its own place for oil to settle. On a pumped system those jobs move to the central vessel, but pump and vessel trouble then affects every evaporator on it.'),
      maybe('failures', 'A gravity unit that slowly loses capacity may have oil collected in the bottom of the evaporator or drop leg, or a level control that is holding the wrong level.'),
      safety('Draining oil from an ammonia system can release ammonia and has injured people.'),
    ],
  }),
  sample({
    id: 'hot-gas-defrost', kind: 'topic', section: 'systems', category: 'sys-defrost', title: 'Hot gas defrost',
    summary: 'Compressor discharge gas is sent into a frosted coil. It condenses there and melts the frost from the inside.',
    keywords: 'HGD hot gas defrosting frost ice coil drain pan defrost relief regulator soft gas bleed hydraulic shock liquid hammer valve group',
    refrigerants: ['r-717'], applies: [{equipmentType: 'evaporator'}, {equipmentType: 'control-valve'}, {equipmentType: 'pressure-regulator'}],
    blocks: [
      fact('description', 'A valve group at the evaporator takes the coil out of cooling, admits hot gas, returns the condensed liquid to the system, and puts the coil back into cooling.'),
      reason('purpose', 'Frost insulates the fins and blocks air flow. Clearing it restores the capacity of the coil.'),
      reason('principle', 'Most of the heat comes from the gas condensing in the coil, not from the gas being hot. The coil pressure is held high enough for the gas to condense above the melting point of ice.'),
      reason('engineering', 'Once the frost is gone, extra hot gas does no useful work. It warms the room, puts moisture back into the air and sends vapour back for the compressors to handle again.'),
      reason('interactions', 'Defrost needs enough other evaporators in cooling to make the gas. The returning liquid and vapour land on a vessel or suction main and can disturb its level and pressure.'),
      reason('installation', 'Low spots in the hot gas main can hold condensed liquid. Piping layout, drainage and valve selection belong to the system designer.'),
      maybe('failures', 'Ice left on the coil may come from low gas pressure, frost built up past what the cycle can clear, a cold drain pan or drain line, or a valve that is leaking or not opening fully.'),
      safety('A fast change in pressure, or gas meeting trapped liquid, can cause hydraulic shock strong enough to break valves and piping. The valve sequence and its timing must come from the system designer and must not be changed on the strength of this page.'),
    ],
  }),
  sample({
    id: 'glycol-loop-basics', kind: 'topic', section: 'systems', category: 'sys-secondary', title: 'Glycol loop basics',
    summary: 'A glycol and water mix carries cooling from the machine room to the loads, so the refrigerant stays in fewer places.',
    keywords: 'glycol brine secondary coolant secondary loop chiller loop propylene ethylene inhibitor refractometer expansion tank air separator hydronic freeze protection burst protection',
    refrigerants: ['propylene-glycol', 'ethylene-glycol'], applies: [{equipmentType: 'secondary-pump'}, {equipmentType: 'plate-heat-exchanger'}, {equipmentType: 'chiller'}],
    blocks: [
      fact('description', 'A basic loop has a chiller, a pump, the loads, an expansion tank, a way to remove air, and strainers. The glycol is sold with corrosion inhibitors made for closed loops.'),
      reason('purpose', 'It keeps the main refrigerant charge in the machine room and away from people and product.'),
      reason('engineering', 'More glycol lowers the freezing point, but it also makes the mix thicker and a poorer carrier of heat. The pump works harder and the heat exchangers do less. The right mix is strong enough for the coldest surface it touches and no stronger than it needs to be.'),
      reason('why', 'The expansion tank takes up the change in volume as the loop warms and cools. It is usually tied in near the pump inlet, so the pump adds pressure to the loop and does not pull the inlet side down.'),
      reason('interactions', 'Topping up with plain water thins the glycol and its inhibitor. The coldest point is the surface inside the chiller, which is colder than the glycol leaving it.'),
      reason('readings', 'Glycol strength is commonly read with a refractometer made for that type of glycol. Inhibitor condition is a separate lab or test-kit question. Pressure drop across the chiller and strainers shows fouling when compared with clean readings at the same flow.'),
      maybe('failures', 'Falling flow may come from a plugged strainer, air in the loop, glycol that is too strong for the temperature, or a chiller starting to freeze inside.'),
      noValues('Strength, freezing point and inhibitor limits come from the data sheet of the exact glycol product in the loop.'),
      safety('Ethylene glycol is poisonous if swallowed. Which glycol is allowed near food or potable water is set by the site and the regulator.'),
    ],
  }),

  // ---------- mechanical ----------
  sample({
    id: 'support-spacing-considerations', kind: 'topic', section: 'mechanical', category: 'mech-supports', title: 'Pipe support spacing: what drives it',
    summary: 'Pipe size is only the start. Contents, insulation, ice, valves and movement all change where supports belong.',
    keywords: 'hanger hangers rod clevis trapeze span sag pipe rack saddle shield anchor guide spring steel support spacing',
    refrigerants: ['r-717', 'r-744'],
    blocks: [
      reason('purpose', 'Supports hold the weight, keep the slope the designer asked for, and guide the pipe as it moves with temperature.'),
      reason('engineering', 'A longer span sags more and bends the pipe harder. The load is the pipe plus what is in it plus what is on it. Insulation, jacketing and ice can add a good deal. A line that normally carries vapour may hold liquid during an upset, a defrost or a test.'),
      reason('why', 'Valves, flanges and strainers are heavy points, so extra support is normally placed near them. Supports close to equipment keep piping weight off nozzles and compressor connections.'),
      reason('interactions', 'Cold lines shrink when they are put into service. A support that locks the pipe where the designer meant it to slide can move that force into a weld, a nozzle or the building steel.'),
      reason('installation', 'On insulated cold pipe, the load is usually carried outside the insulation on a saddle or shield so the vapour barrier is not broken. The structure above also has to be able to carry the load, and that is a question for the engineer.'),
      maybe('failures', 'Sagging pipe, crushed insulation or ice at a hanger may point to a span that is too long, a missing saddle or a torn vapour barrier.'),
      noValues('Use the project drawings and specification. The Supports table in this app names where its own figures came from.'),
      safety('Overhead work and suspended loads can kill. Hanger and structure loads need an engineer when they are outside the project drawings.'),
    ],
  }),

  // ---------- equipment ----------
  sample({
    id: 'screw-compressor-overview', kind: 'equipment', section: 'equipment', category: 'eq-compressors', title: 'Screw compressor overview',
    summary: 'Turning rotors trap gas and squeeze it along their length. Oil seals, cools and lubricates.',
    keywords: 'twin screw single screw rotary screw rotors slide valve slide stop volume ratio Vi oil separator oil cooling thermosiphon liquid injection economizer package',
    refrigerants: ['r-717', 'r-744', 'r-134a', 'r-507a'],
    applies: [{equipmentType: 'screw-compressor', manufacturer: 'sample-maker', model: 'sample-model-1', note: 'Tied to a made-up model to show how the link works.'}],
    blocks: [
      fact('description', 'Most industrial packages are oil-flooded. The compressor, motor, oil separator, oil cooler, oil filters and control panel are built on one base. Twin-screw and single-screw designs are both in use.'),
      reason('principle', 'Gas fills the space between the rotors at the suction end. As the rotors turn, that space is closed off, moves along and gets smaller. The gas leaves when the space lines up with the discharge port.'),
      reason('engineering', 'The port position sets how much the gas is squeezed inside the machine before it is let out. If that does not match the system pressures, the gas is squeezed too much or too little and power is wasted. Some machines can change their volume ratio to suit.'),
      reason('why', 'Oil goes in with the gas, so it has to be taken back out. That is why a large separator sits right after the compressor. The oil also carries away much of the heat of compression, so it needs a cooler.'),
      reason('interactions', 'Oil cooling may use water or glycol, refrigerant in a thermosiphon loop, or liquid injection. Each ties the compressor to another part of the plant. Low discharge pressure can upset oil flow on machines that rely on system pressure to move oil.'),
      reason('readings', 'Useful trends are suction and discharge pressure, discharge temperature, oil pressure, oil temperature, oil filter pressure drop, slide position and motor current. Compare them under similar load.'),
      maybe('failures', 'High oil temperature may come from a fouled oil cooler, poor flow on the cooling side or a sticking oil temperature valve. High oil use may come from worn or badly seated coalescer elements, or an oil return line that is blocked.'),
      noValues('Limits and alarm points come from the manual for the exact model and serial number.'),
      safety('A compressor holds pressure, stored energy and refrigerant even when it is stopped, and it may start on its own.'),
    ],
  }),
  sample({
    id: 'evaporative-condenser-overview', kind: 'equipment', section: 'equipment', category: 'eq-condensers', title: 'Evaporative condenser overview',
    summary: 'Water sprayed over a coil evaporates into moving air and carries the heat away. Refrigerant condenses inside the coil.',
    keywords: 'evap condenser tower condensing coil spray nozzles drift eliminators sump basin wet bulb scale blowdown bleed water treatment head pressure P-trap drop leg',
    refrigerants: ['r-717'], applies: [{equipmentType: 'evaporative-condenser'}],
    blocks: [
      fact('description', 'The main parts are the condensing coil, spray pump and nozzles, fans, drift eliminators, and a basin with make-up water and a bleed.'),
      reason('principle', 'Discharge gas enters the coil, gives up heat to the wet outside surface and leaves as liquid. Most of that heat leaves the unit in the water that evaporates.'),
      reason('engineering', 'Because the cooling comes from evaporation, performance follows the wet-bulb temperature of the air, not the dry-bulb. On a humid day the same condenser needs a higher condensing pressure to reject the same heat.'),
      reason('why', 'Where several coils share a drain, each outlet usually drops through a leg with a liquid trap. The liquid in the leg makes up for small differences in pressure drop, so one coil does not back liquid up into another.'),
      reason('interactions', 'Evaporation leaves minerals behind, so water treatment and bleed affect coil life and head pressure. Air and other non-condensable gas gather in the condenser and take up space.'),
      reason('installation', 'Air that leaves the unit must not be drawn back in. Nearby walls and other units affect this, so placement follows the maker and the designer.'),
      maybe('failures', 'Lost capacity may come from scale on the coil, plugged nozzles, a slipping fan drive, moist air being drawn back in, or liquid held up in the coil.'),
      safety('Warm water systems can grow Legionella and spread it in the mist. Fans can start on their own, and the coil holds refrigerant at high pressure.'),
    ],
  }),

  // ---------- troubleshooting ----------
  sample({
    id: 'high-head-pressure', kind: 'fault', section: 'troubleshooting', category: 'ts-pressures', title: 'High head pressure',
    summary: 'Condensing pressure is higher than normal for the load and the weather. Each cause below is a possibility to test.',
    keywords: 'high discharge pressure high head high condensing pressure HP trip non-condensables air in system foul gas scale purger hot day',
    refrigerants: ['r-717'], applies: [{equipmentType: 'evaporative-condenser'}, {equipmentType: 'purger'}],
    blocks: [
      reason('description', 'Head pressure settles where the condensers can reject all the heat sent to them. It goes up when there is more heat, less condensing ability, or gas in the condenser that cannot condense.'),
      reason('readings', 'Compare with past logs at a similar load and wet-bulb temperature. A hot, humid day may explain a rise with nothing wrong. A second gauge or transmitter helps rule out a bad reading.'),
      maybe('troubleshooting', 'Not enough water on the coil: spray pump off, low basin level, plugged nozzles or a plugged strainer.'),
      maybe('troubleshooting', 'Not enough air: fan off, belt slipping, fan turning the wrong way after electrical work, or blocked inlets and eliminators.'),
      maybe('troubleshooting', 'Scale or dirt on the coil. This tends to build slowly and show in the trend over months.'),
      maybe('troubleshooting', 'Non-condensable gas in the condenser. With a single-component refrigerant such as ammonia, a condensing pressure clearly above the saturation pressure for the drained liquid temperature points this way. Look at the purger and at any part of the plant that runs in a vacuum.'),
      maybe('troubleshooting', 'Liquid backed up in the condenser, which takes away working coil surface. Possible reasons are a restricted drain, a full receiver or poor pressure equalizing.'),
      maybe('troubleshooting', 'More heat than usual from added load, a defrost or a valve leaking discharge gas back to the suction side.'),
      reason('interactions', 'High head pressure raises motor load and discharge temperature on every high-stage compressor connected to it.'),
      safety('High pressure can lift relief valves. High-pressure cut-outs must never be bypassed, and purging ammonia can release it.'),
    ],
  }),
  sample({
    id: 'low-suction-pressure', kind: 'fault', section: 'troubleshooting', category: 'ts-pressures', title: 'Low suction pressure',
    summary: 'The compressors are pulling vapour away faster than the evaporators make it, or something is in the way.',
    keywords: 'low suction low back pressure starved evaporator low charge short of refrigerant plugged strainer frosted coil vacuum LP trip',
    refrigerants: ['r-717'], applies: [{equipmentType: 'evaporator'}, {equipmentType: 'strainer'}, {equipmentType: 'screw-compressor'}],
    blocks: [
      reason('description', 'Suction pressure settles where vapour made by the evaporators equals vapour taken by the compressors. A low reading means less boiling, too much compressor capacity running, or a restriction between the two.'),
      reason('readings', 'Compare the pressure at the compressor with the pressure at the vessel or evaporator. A large difference points to a restriction in between. Little difference points to the load, the liquid feed or the compressor control.'),
      maybe('troubleshooting', 'Low load: doors closed, product finished or fans off, with too much compressor capacity still running.'),
      maybe('troubleshooting', 'Evaporators short of liquid: a solenoid that is not opening, a plugged strainer, a valve left closed, or a pump that has lost its prime.'),
      maybe('troubleshooting', 'Coils that cannot pick up heat: heavy frost, dirty fins, failed fans, or oil lying inside the tubes.'),
      maybe('troubleshooting', 'A restriction in the suction line: a partly closed valve, a plugged suction strainer or a regulator that is not opening.'),
      maybe('troubleshooting', 'Low refrigerant charge, or liquid held somewhere it should not be, such as in the condenser or in an idle coil.'),
      maybe('troubleshooting', 'A sensor that has drifted, or a control target that was changed.'),
      reason('interactions', 'As suction pressure drops, liquid in the vessels can boil and disturb the pumps. If any part of the plant runs in a vacuum, air and moisture can be drawn in through a leak.'),
      safety('Low suction on a water or glycol chiller can freeze and burst it. Low-pressure cut-outs must never be bypassed.'),
    ],
  }),
  sample({
    id: 'pump-cavitation-npsh', kind: 'fault', section: 'troubleshooting', category: 'ts-pumps', title: 'Pump cavitation and NPSH',
    summary: 'Liquid boils at the pump inlet and the bubbles collapse inside the pump. The fix is usually on the inlet side.',
    keywords: 'net positive suction head NPSHa NPSHr cavitating losing prime vapour bound gas bound noisy pump gravel ammonia pump vortex suction head',
    refrigerants: ['r-717', 'r-744', 'propylene-glycol', 'water'], applies: [{equipmentType: 'refrigerant-pump'}, {equipmentType: 'secondary-pump'}],
    media: [{kind: 'sketch', target: 'bw-ecc', caption: 'An eccentric reducer is often used at a pump inlet so gas does not collect at the top.'}],
    blocks: [
      reason('description', 'NPSH available is how far the liquid at the pump inlet is from boiling. NPSH required is what that pump needs at that flow, and it comes from the maker\'s curve. The pump is in trouble when the available amount falls to the required amount or below.'),
      reason('engineering', 'Liquid in a refrigerant vessel is already at its boiling point. The vapour pressure above it gives no margin, so the margin comes almost entirely from the height of liquid above the pump, less the friction in the inlet line.'),
      reason('why', 'That is why refrigerant vessels are set above their pumps and why inlet lines are kept short, large and simple.'),
      reason('interactions', 'When compressors load up quickly, vessel pressure drops and the liquid is suddenly above its boiling point. It then boils in the vessel and the inlet line, even though nothing at the pump has changed.'),
      reason('readings', 'Signs are a noise like gravel, a swinging discharge pressure and a swinging motor current. Low or unsteady pressure across the pump, with normal rotation, also fits.'),
      maybe('troubleshooting', 'Low vessel level, or a level control that reads high.'),
      maybe('troubleshooting', 'Plugged inlet strainer or a partly closed inlet valve.'),
      maybe('troubleshooting', 'Suction pressure falling too fast because of how the compressors are loading.'),
      maybe('troubleshooting', 'Pump running too far out on its curve because too many valves are open downstream.'),
      maybe('troubleshooting', 'Heat getting into the inlet line through damaged insulation, or a vortex pulling vapour down from the vessel.'),
      noValues('Required NPSH comes from the pump maker\'s curve for the exact model, impeller and speed.'),
      safety('Opening a refrigerant pump or strainer can release liquid refrigerant that is still trapped inside.'),
    ],
  }),

  // ---------- electrical ----------
  sample({
    id: 'motor-starter-types', kind: 'topic', section: 'electrical', category: 'el-starters', title: 'Motor starter types',
    summary: 'Across-the-line, wye-delta, autotransformer, soft starter and variable speed drive: what each one does to starting current and torque.',
    keywords: 'DOL direct on line across the line star delta wye delta autotransformer part winding soft start solid state VFD VSD variable frequency drive inrush contactor overload MCC',
    applies: [{equipmentType: 'motor-starter'}, {equipmentType: 'variable-speed-drive'}, {equipmentType: 'motor'}],
    blocks: [
      reason('purpose', 'A starter connects the motor to the supply, protects it from overload and may limit how hard it pulls on the supply while starting.'),
      fact('description', 'An across-the-line starter puts full voltage on the motor at once. Wye-delta and autotransformer starters begin at reduced winding voltage and then change over. A soft starter ramps the voltage electronically. A variable speed drive changes both voltage and frequency.'),
      reason('engineering', 'Lower starting voltage means lower current, but torque falls off even faster than current does. A reduced-voltage starter therefore needs the load to be light at start. A drive that also lowers the frequency can keep good torque at low speed.'),
      reason('interactions', 'Compressors are normally started unloaded. If the slide valve or unloaders are not in the start position, a reduced-voltage start may stall or trip.'),
      {field: 'why', claim: 'explanation', body: 'Older practice treated electromechanical reduced-voltage starters, such as wye-delta, as the usual choice for large compressor motors.', status: 'outdated', statusNote: 'Sample text, no source attached. Marked outdated to show how that status looks: soft starters and variable speed drives are now common choices too.'},
      maybe('failures', 'A motor that hums and will not turn may have lost a phase, failed to change over from start to run, or be held by a loaded compressor.'),
      noValues('Overload settings, wire sizes and fuse sizes come from the motor nameplate, the starter maker and the electrical code.'),
      safety('Electrical work can kill by shock and arc flash. Drives hold a charge after the power is off. This work is for qualified and authorized people.'),
    ],
  }),
  sample({
    id: 'level-control-loop', kind: 'topic', section: 'electrical', category: 'el-control-loops', title: 'Liquid level control loop',
    summary: 'A sensor reads the vessel level, a controller compares it with the target, and a valve lets liquid in.',
    keywords: 'level controller float switch level probe capacitance level transmitter make-up solenoid motorized valve modulating setpoint high level cutout HLCO surge PID column',
    refrigerants: ['r-717', 'r-744'], applies: [{equipmentType: 'level-control'}, {equipmentType: 'recirculator'}, {equipmentType: 'control-valve'}],
    blocks: [
      fact('description', 'The loop has a level sensor on the vessel or on a column beside it, a controller or PLC, and a make-up liquid valve. High-level and low-level safeties are separate from the control loop.'),
      reason('principle', 'With on-off control, the valve opens below one level and closes above another. With modulating control, the valve moves to a position that depends on how far the level is from the target.'),
      reason('why', 'The high-level safety protects the compressors from liquid. It is kept separate so one failed sensor cannot take out both the control and the protection.'),
      reason('engineering', 'Boiling liquid swells with bubbles. When suction pressure drops quickly, the level can appear to rise even though no liquid has been added. A loop tuned to react too fast will chase that swell.'),
      reason('interactions', 'Level is affected by defrost returns, evaporators starting and stopping, suction pressure and the pressure feeding the make-up valve.'),
      reason('readings', 'Compare the controller reading with the sight glass or frost line on the column. If they disagree, question the sensor before the tuning.'),
      maybe('failures', 'A false level may come from oil in the lower column connection, a closed column valve, a warm column that boils its own liquid, or a sensor that has lost its calibration.'),
      maybe('failures', 'Level that keeps swinging may come from a make-up valve that is too large, tuning that is too quick, or heavy changes in load.'),
      safety('A disabled high-level safety can let liquid reach a compressor. Testing and bypassing safeties is controlled work.'),
    ],
  }),

  // ---------- drawings ----------
  sample({
    id: 'eccentric-reducer-orientation', kind: 'sketch', section: 'drawings', category: 'dr-piping', title: 'Eccentric reducer: flat side up or flat side down',
    summary: 'Turn the flat side so that whatever must not collect in the line has nowhere to sit.',
    keywords: 'ecc reducer FOT FOB flat on top flat on bottom flat side up down belly pump suction gas pocket liquid trap oil trap butt weld offset reducer concentric',
    refrigerants: ['r-717', 'r-744', 'propylene-glycol', 'water'], applies: [{equipmentType: 'refrigerant-pump'}, {equipmentType: 'secondary-pump'}],
    media: [{kind: 'sketch', target: 'bw-ecc', caption: 'Eccentric reducer. One side stays straight and the other side slopes.'}, {kind: 'sketch', target: 'bw-conc', caption: 'Concentric reducer, for comparison. Both sides slope.'}],
    blocks: [
      fact('description', 'An eccentric reducer has one straight side, so the centrelines of the two ends do not line up. A concentric reducer keeps the centrelines in line.'),
      reason('why', 'In a level liquid line to a pump, flat side up keeps the top of the pipe straight so gas has no high pocket to collect in. In a level vapour line, flat side down keeps the bottom straight so liquid and oil can drain along.'),
      reason('engineering', 'A concentric reducer in a level line leaves a pocket at the top on the large side and a step at the bottom. Whether that matters depends on what is flowing and which way the line falls.'),
      reason('interactions', 'The offset moves the centreline, so it changes the take-off, the pipe elevation and the next support. Where a pump inlet is fed from above, some guides treat the orientation differently.'),
      reason('installation', 'The piping drawing governs. If the drawing does not show the orientation, ask before welding.'),
      safety('Cutting or welding on refrigerant piping can cause fire, explosion or release.'),
    ],
  }),

  // ---------- knowledge ----------
  sample({
    id: 'latent-heat', kind: 'topic', section: 'knowledge', category: 'kn-refrigeration', title: 'Latent heat and sensible heat',
    summary: 'Sensible heat changes temperature. Latent heat changes liquid to vapour, or back, with no change in temperature.',
    keywords: 'latent heat of vaporization heat of fusion sensible heat boiling condensing saturation superheat subcooling enthalpy phase change flash gas',
    refrigerants: ['r-717', 'r-744'],
    blocks: [
      fact('description', 'A pure liquid held at a steady pressure boils at one temperature. While it boils, the heat it takes in goes into making vapour, not into raising the temperature.'),
      reason('principle', 'Refrigeration uses that heat twice. Liquid boils in the evaporator and takes heat from the load. Vapour condenses in the condenser and gives the heat back, along with the heat added by the compressor.'),
      reason('engineering', 'Boiling a refrigerant moves much more heat for each unit of mass than warming the same liquid by a few degrees. Ammonia has a high latent heat, so an ammonia plant circulates less mass for the same cooling than most other refrigerants would need.'),
      reason('interactions', 'Pressure sets the boiling temperature, which is why suction pressure stands in for evaporating temperature. Some blends boil over a range of temperatures at one pressure. This is called glide.'),
      reason('readings', 'Vapour warmer than its boiling temperature is superheated. Liquid colder than its boiling temperature is subcooled. Both need a pressure and a temperature taken at the same place.'),
      noValues('Latent heat changes with pressure and refrigerant. Use a published property table for the exact refrigerant.'),
      safety('Liquid refrigerant that escapes can boil at once, freeze skin and eyes, and make a large cloud of vapour.'),
    ],
  }),
];
