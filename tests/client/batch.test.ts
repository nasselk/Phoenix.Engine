import { describe, expect, test } from "bun:test";

import { BatchedMesh, BoxGeometry, BufferAttribute, Color, Group, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, type Object3D, Sprite, Vector3 } from "three";

import { Batcher, type BatchOptions } from "../../client/src/rendering/lib/Batcher";

function batch(root: Object3D, options?: BatchOptions): BatchedMesh[] {
	return new Batcher().batch(root, options);
}

function batchesIn(root: Object3D): BatchedMesh[] {
	return root.children.filter((child): child is BatchedMesh => child instanceof BatchedMesh);
}

function meshesIn(root: Object3D): Mesh[] {
	const meshes: Mesh[] = [];

	root.traverse((object) => {
		if (object instanceof Mesh && object.constructor === Mesh) {
			meshes.push(object);
		}
	});

	return meshes;
}

describe("Batcher", () => {
	test("meshes sharing a material become instances of one batch, each geometry stored once", () => {
		const root = new Group();
		const box = new BoxGeometry();
		const wood = new MeshBasicMaterial();
		const shelf = new Group();

		shelf.position.set(10, 0, 0);
		root.add(shelf);

		for (let i = 0; i < 3; i++) {
			const crate = new Mesh(box, wood);

			crate.position.set(i * 2, 0, 0);
			shelf.add(crate);
		}

		const [batched] = batch(root);

		expect(batchesIn(root)).toHaveLength(1);
		expect(batched!.instanceCount).toBe(3);
		expect(batched!.maxInstanceCount).toBe(3);
		expect(meshesIn(root)).toHaveLength(0);

		const matrix = new Matrix4();

		batched!.getMatrixAt(2, matrix);

		expect(new Vector3().setFromMatrixPosition(matrix).x).toBe(14);
	});

	test("instancesOf says where each batched mesh is drawn now, one instance per material, and nothing for a mesh it left", () => {
		const root = new Group();
		const box = new BoxGeometry();
		const wood = new MeshBasicMaterial();
		const stone = new MeshLambertMaterial();
		const crate = new Mesh(box, wood);
		const pillar = new Mesh(box, stone);
		const kept = new Mesh(box, wood);

		const halves = new BoxGeometry();

		halves.clearGroups();
		halves.addGroup(0, 18, 0);
		halves.addGroup(18, 18, 1);

		const both = new Mesh(halves, [wood, stone]);

		crate.position.set(1, 0, 0);
		pillar.position.set(2, 0, 0);
		both.position.set(3, 0, 0);
		kept.userData.batch = false;
		root.add(crate, pillar, both, kept);

		const batcher = new Batcher();
		const batches = batcher.batch(root);
		const matrix = new Matrix4();
		const at = (mesh: Mesh) =>
			batcher.instancesOf(mesh).map(({ batch, id }) => {
				batch.getMatrixAt(id, matrix);

				return { batch: batches.indexOf(batch), x: new Vector3().setFromMatrixPosition(matrix).x };
			});

		expect(at(crate)).toEqual([{ batch: 0, x: 1 }]);
		expect(at(pillar)).toEqual([{ batch: 1, x: 2 }]);
		expect(at(both)).toEqual([
			{ batch: 0, x: 3 },
			{ batch: 1, x: 3 },
		]);
		expect(batcher.instancesOf(kept)).toEqual([]);
	});

	test("a sprite or label inside a batched mesh stays where it was in the world", () => {
		const root = new Group();
		const crate = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
		const label = new Sprite();

		crate.position.set(3, 1, -2);
		label.position.set(0, 2, 0);
		crate.add(label);
		root.add(crate);
		root.updateMatrixWorld(true);

		const before = label.getWorldPosition(new Vector3());

		batch(root);
		root.updateMatrixWorld(true);

		expect(label.parent).not.toBeNull();
		expect(label.getWorldPosition(new Vector3()).toArray()).toEqual(before.toArray());
	});

	test("vertex-coloured meshes are batched too, apart from plain ones", () => {
		const root = new Group();
		const material = new MeshBasicMaterial({ vertexColors: true });
		const painted = new BoxGeometry();

		painted.setAttribute("color", new BufferAttribute(new Float32Array(painted.getAttribute("position").count * 3).fill(1), 3));

		root.add(new Mesh(painted, material), new Mesh(painted, material), new Mesh(new BoxGeometry(), material));

		const batches = batch(root);

		expect(batches).toHaveLength(2);
		expect(batches.map((batched) => batched.instanceCount).sort()).toEqual([1, 2]);
	});

	test("a mesh with several materials is split by material", () => {
		const root = new Group();
		const faces = Array.from({ length: 6 }, (_, i) => new MeshBasicMaterial({ color: i % 2 === 0 ? 0xff0000 : 0x0000ff }));

		root.add(new Mesh(new BoxGeometry(), faces));

		expect(batch(root)).toHaveLength(6);
	});

	test("leaves invisible meshes, other kinds of mesh and opted-out meshes alone", () => {
		const root = new Group();
		const material = new MeshBasicMaterial();
		const hidden = new Mesh(new BoxGeometry(), material);
		const kept = new Mesh(new BoxGeometry(), material);

		class Special extends Mesh {}

		const special = new Special(new BoxGeometry(), material);

		hidden.visible = false;
		kept.userData.batch = false;
		root.add(hidden, kept, special, new Mesh(new BoxGeometry(), material));

		const batches = batch(root);

		expect(batches).toHaveLength(1);
		expect(batches[0]!.instanceCount).toBe(1);
		expect(hidden.parent).toBe(root);
		expect(kept.parent).toBe(root);
		expect(special.parent).toBe(root);
	});

	test("keeps each mesh's shadow settings", () => {
		const root = new Group();
		const material = new MeshBasicMaterial();
		const caster = new Mesh(new BoxGeometry(), material);
		const flat = new Mesh(new BoxGeometry(), material);

		caster.castShadow = true;
		root.add(caster, flat);

		const batches = batch(root);

		expect(batches).toHaveLength(2);
		expect(batches.map((batched) => batched.castShadow).sort()).toEqual([false, true]);
	});

	test("with tints, materials alike but for their colour share one batch, drawn in white with each instance in its own colour", () => {
		const root = new Group();
		const box = new BoxGeometry();
		const red = new MeshLambertMaterial({ color: 0xff0000 });
		const blue = new MeshLambertMaterial({ color: 0x0000ff });

		root.add(new Mesh(box, red), new Mesh(box, blue), new Mesh(box, red));

		const [batched, ...rest] = batch(root, { tints: true });
		const color = new Color();

		expect(rest).toHaveLength(0);
		expect(batched!.instanceCount).toBe(3);
		expect((batched!.material as MeshLambertMaterial).color.getHex()).toBe(0xffffff);
		expect(red.color.getHex()).toBe(0xff0000);
		expect([0, 1, 2].map((id) => batched!.getColorAt(id, color).getHex())).toEqual([0xff0000, 0x0000ff, 0xff0000]);
	});

	test("with tints, materials that differ in more than their colour keep batches of their own", () => {
		const root = new Group();
		const box = new BoxGeometry();

		root.add(new Mesh(box, new MeshLambertMaterial({ color: 0xff0000 })), new Mesh(box, new MeshLambertMaterial({ color: 0x0000ff, emissive: 0x0000ff })), new Mesh(box, new MeshBasicMaterial({ color: 0x00ff00 })));

		expect(batch(root, { tints: true })).toHaveLength(3);
	});

	test("with tints, a shared batch's material keeps the defines and shader patch of the materials it stands for, and is freed with it", () => {
		const root = new Group();
		const box = new BoxGeometry();
		const patch = (): void => {};
		const tinted = [0xff0000, 0x00ff00].map((color) => {
			const material = new MeshLambertMaterial({ color });

			material.defines = { STONE: "" };
			material.onBeforeCompile = patch;
			material.customProgramCacheKey = () => "stone";

			return material;
		});

		root.add(...tinted.map((material) => new Mesh(box, material)));

		const batcher = new Batcher();
		const [batched] = batcher.batch(root, { tints: true });
		const material = batched!.material as MeshLambertMaterial;
		let disposed = false;

		material.addEventListener("dispose", () => {
			disposed = true;
		});

		expect(material.defines).toEqual({ STONE: "" });
		expect(material.onBeforeCompile).toBe(patch);
		expect(material.customProgramCacheKey()).toBe("stone");

		batcher.release(root);

		expect(disposed).toBe(true);
	});

	test("with a budget, a batch is cut across its longest side into pieces of at most that many triangles", () => {
		const root = new Group();
		const box = new BoxGeometry();
		const material = new MeshBasicMaterial();

		for (let i = 0; i < 8; i++) {
			const crate = new Mesh(box, material);

			crate.position.set(i * 10, 0, (i % 2) * 3);
			root.add(crate);
		}

		const batches = batch(root, { budget: 24 });
		const matrix = new Matrix4();
		const spans = batches.map((batched) => {
			const xs = Array.from({ length: batched.instanceCount }, (_, id) => new Vector3().setFromMatrixPosition(batched.getMatrixAt(id, matrix)).x);

			return [Math.min(...xs), Math.max(...xs)];
		});

		expect(batches).toHaveLength(4);
		expect(batches.every((batched) => batched.instanceCount === 2)).toBe(true);
		expect(spans.every(([min, max]) => max! - min! === 10)).toBe(true);
	});

	test("with a budget, a batch within it stays whole", () => {
		const root = new Group();
		const material = new MeshBasicMaterial();

		for (let i = 0; i < 8; i++) {
			root.add(new Mesh(new BoxGeometry(), material));
		}

		expect(batch(root, { budget: 1000 })).toHaveLength(1);
	});

	test("destroying the batcher frees and removes every batch it made, across roots", () => {
		const batcher = new Batcher();
		const level = new Group();
		const props = new Group();
		const material = new MeshBasicMaterial();

		level.add(new Mesh(new BoxGeometry(), material));
		props.add(new Mesh(new BoxGeometry(), material));

		const made = [...batcher.batch(level), ...batcher.batch(props)];
		let disposed = 0;

		for (const batched of made) {
			batched.addEventListener("dispose", () => disposed++);
		}

		batcher.destroy();

		expect(disposed).toBe(2);
		expect(batchesIn(level)).toHaveLength(0);
		expect(batchesIn(props)).toHaveLength(0);
	});
});
