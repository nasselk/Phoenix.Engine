import { BatchedMesh, BufferAttribute, BufferGeometry, Color, Matrix4, Mesh, Object3D, Vector3 } from "three";
/**
 * Draws static scenery in few draw calls, and frees what it made when the renderer goes. Reached as
 * `engine.renderer.batcher`.
 */
export class Batcher {
    constructor() {
        /** Every batch made so far, by the root it was made under. */
        this.batches = new Map();
        /** The white materials it made for batches whose parts differ only by colour, by the root they were made under. */
        this.owned = new Map();
        /** Where each mesh it batched is drawn now. */
        this.instances = new WeakMap();
    }
    /**
     * Draws every plain mesh under `root` that never moves in a few calls: one `BatchedMesh` per material,
     * shadow setting and geometry layout, added to `root`. Each distinct geometry is stored once and every
     * mesh using it becomes an instance, which keeps its own culling, visibility and raycast hit.
     * `options.tints` puts materials alike but for their colour in one batch, and `options.budget` cuts a
     * batch into pieces of at most that many triangles, so pieces off screen are not drawn.
     *
     * In place: the batched meshes leave the scene, and everything else stays where it was — sprites,
     * text, invisible objects, other kinds of mesh, and anything with `userData.batch = false`. A batched
     * mesh's children stay too, under an empty object standing where the mesh stood.
     *
     * For scenery only: a batched mesh no longer exists, so moving it afterwards does nothing. The
     * batches are freed with the renderer, or sooner with `release(root)`.
     *
     * @returns The batches it made.
     */
    batch(root, options = {}) {
        const { tints = false, budget = 0 } = options;
        root.updateMatrixWorld(true);
        const toRoot = new Matrix4().copy(root.matrixWorld).invert();
        const meshes = [];
        root.traverseVisible((object) => {
            if (object !== root && Batcher.batchable(object)) {
                meshes.push(object);
            }
        });
        const buckets = new Map();
        const looks = new Map();
        const slices = new Map();
        for (const mesh of meshes) {
            const geometry = mesh.geometry;
            const matrix = new Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld);
            const materials = mesh.material;
            const pieces = [];
            if (Array.isArray(materials)) {
                geometry.groups.forEach((group, index) => {
                    const material = materials[group.materialIndex ?? 0];
                    if (material === undefined) {
                        return;
                    }
                    const geometryKey = `${geometry.uuid}:${index}`;
                    let slice = slices.get(geometryKey);
                    if (slice === undefined) {
                        slice = Batcher.part(geometry, group.start, group.count);
                        slices.set(geometryKey, slice);
                    }
                    pieces.push({ material, geometry: slice, geometryKey });
                });
            }
            else {
                pieces.push({ material: materials, geometry, geometryKey: geometry.uuid });
            }
            for (const piece of pieces) {
                let look = looks.get(piece.material);
                if (look === undefined) {
                    look = tints ? Batcher.look(piece.material) : piece.material.uuid;
                    looks.set(piece.material, look);
                }
                const key = `${look}|${mesh.castShadow}|${mesh.receiveShadow}|${Batcher.layout(piece.geometry)}`;
                let bucket = buckets.get(key);
                if (bucket === undefined) {
                    bucket = { material: piece.material, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, parts: [] };
                    buckets.set(key, bucket);
                }
                bucket.parts.push({ mesh, geometry: piece.geometry, geometryKey: piece.geometryKey, matrix, material: piece.material });
            }
        }
        const batches = [];
        for (const { material, castShadow, receiveShadow, parts: all } of buckets.values()) {
            const tinted = all.some((part) => part.material !== material);
            let drawn = material;
            if (tinted) {
                const white = material.clone();
                white.color.set(0xffffff);
                white.defines = { ...material.defines };
                white.onBeforeCompile = material.onBeforeCompile;
                white.customProgramCacheKey = material.customProgramCacheKey;
                drawn = white;
                this.owned.set(root, [...(this.owned.get(root) ?? []), white]);
            }
            for (const parts of Batcher.split(all, budget)) {
                const unique = new Map();
                for (const { geometryKey, geometry } of parts) {
                    unique.set(geometryKey, geometry);
                }
                let vertices = 0;
                let indices = 0;
                for (const geometry of unique.values()) {
                    vertices += geometry.getAttribute("position").count;
                    indices += geometry.index?.count ?? 0;
                }
                const batched = new BatchedMesh(parts.length, vertices, indices, drawn);
                const ids = new Map();
                for (const [geometryKey, geometry] of unique) {
                    ids.set(geometryKey, batched.addGeometry(geometry));
                }
                for (const part of parts) {
                    const id = batched.addInstance(ids.get(part.geometryKey));
                    batched.setMatrixAt(id, part.matrix);
                    this.instances.set(part.mesh, [...(this.instances.get(part.mesh) ?? []), { batch: batched, id }]);
                    if (tinted) {
                        batched.setColorAt(id, part.material.color);
                    }
                }
                batched.castShadow = castShadow;
                batched.receiveShadow = receiveShadow;
                root.add(batched);
                batches.push(batched);
            }
        }
        for (const geometry of slices.values()) {
            geometry.dispose();
        }
        const stands = [];
        for (const mesh of meshes) {
            const parent = mesh.parent;
            if (parent === null) {
                continue;
            }
            if (mesh.children.length > 0) {
                const stand = new Object3D();
                stand.name = mesh.name;
                stand.position.copy(mesh.position);
                stand.quaternion.copy(mesh.quaternion);
                stand.scale.copy(mesh.scale);
                for (const child of [...mesh.children]) {
                    stand.add(child);
                }
                parent.add(stand);
                stands.push(stand);
            }
            parent.remove(mesh);
        }
        for (const stand of stands) {
            if (stand.children.length === 0) {
                stand.removeFromParent();
            }
        }
        this.batches.set(root, [...(this.batches.get(root) ?? []), ...batches]);
        return batches;
    }
    /**
     * Where a mesh it batched is drawn now: one instance per material it was drawn with, empty for a mesh it never batched. For
     * acting on one piece of scenery after batching, like hiding it (`batch.setVisibleAt(id, false)`) or tinting it (`setColorAt`).
     */
    instancesOf(mesh) {
        return this.instances.get(mesh) ?? [];
    }
    /** Frees the batches made under `root` and forgets them, for scenery taken down before the renderer goes (a level unloaded). */
    release(root) {
        for (const batched of this.batches.get(root) ?? []) {
            batched.removeFromParent();
            batched.dispose();
        }
        this.batches.delete(root);
        for (const material of this.owned.get(root) ?? []) {
            material.dispose();
        }
        this.owned.delete(root);
    }
    /** Frees every batch it made. The renderer calls it when it is destroyed. */
    destroy() {
        for (const root of [...this.batches.keys()]) {
            this.release(root);
        }
    }
    /** The parts in pieces of at most `budget` triangles (or one part), each cut from the last across its longest side where half its triangles lie on either side. */
    static split(parts, budget) {
        const items = parts.map((part) => {
            if (part.geometry.boundingSphere === null) {
                part.geometry.computeBoundingSphere();
            }
            const geometry = part.geometry;
            const triangles = (geometry.index?.count ?? geometry.getAttribute("position").count) / 3;
            return { part, triangles, middle: geometry.boundingSphere.center.clone().applyMatrix4(part.matrix) };
        });
        const pieces = [];
        const cut = (piece) => {
            const triangles = piece.reduce((sum, item) => sum + item.triangles, 0);
            if (budget <= 0 || triangles <= budget || piece.length < 2) {
                pieces.push(piece.map((item) => item.part));
                return;
            }
            const min = new Vector3(Infinity, Infinity, Infinity);
            const max = new Vector3(-Infinity, -Infinity, -Infinity);
            for (const { middle } of piece) {
                min.min(middle);
                max.max(middle);
            }
            const size = max.sub(min);
            const axis = size.x >= size.y && size.x >= size.z ? "x" : size.y >= size.z ? "y" : "z";
            piece.sort((a, b) => a.middle[axis] - b.middle[axis]);
            let half = 0;
            let at = 0;
            while (at < piece.length - 1 && half + piece[at].triangles <= triangles / 2) {
                half += piece[at].triangles;
                at++;
            }
            at = Math.min(Math.max(at, 1), piece.length - 1);
            cut(piece.slice(0, at));
            cut(piece.slice(at));
        };
        cut(items);
        return pieces;
    }
    /** What a material looks like but for its colour: materials alike but for it share a batch, each part drawn in its own colour. Its own id when it has no colour. */
    static look(material) {
        if (!(material.color instanceof Color)) {
            return material.uuid;
        }
        const parts = [material.type, material.customProgramCacheKey()];
        for (const [name, value] of Object.entries(material)) {
            if (name === "uuid" || name === "id" || name === "name" || name === "color" || name === "version" || name === "_listeners" || typeof value === "function") {
                continue;
            }
            parts.push(`${name}=${Batcher.describe(value)}`);
        }
        return parts.join(";");
    }
    static describe(value) {
        if (value === null || typeof value !== "object") {
            return String(value);
        }
        if (value instanceof Color) {
            return value.getHexString();
        }
        if ("uuid" in value) {
            return String(value.uuid);
        }
        if (Array.isArray(value)) {
            return `[${value.map((item) => Batcher.describe(item)).join(",")}]`;
        }
        if ("toArray" in value && typeof value.toArray === "function") {
            return `(${value.toArray().join(",")})`;
        }
        return JSON.stringify(value);
    }
    /** What every geometry sharing a batch must agree on: the same attributes, laid out the same way, and an index or none. */
    static layout(geometry) {
        const attributes = Object.keys(geometry.attributes)
            .sort()
            .map((name) => {
            const attribute = geometry.getAttribute(name);
            return `${name}:${attribute.itemSize}:${attribute.normalized}`;
        });
        return `${attributes.join(",")}|${geometry.index === null ? "flat" : "indexed"}`;
    }
    /** The part of a geometry one material group draws, as a geometry of its own. */
    static part(geometry, start, count) {
        const slice = new BufferGeometry();
        if (geometry.index !== null) {
            for (const [name, attribute] of Object.entries(geometry.attributes)) {
                slice.setAttribute(name, attribute);
            }
            slice.setIndex(new BufferAttribute(geometry.index.array.slice(start, start + count), 1));
        }
        else {
            for (const [name, attribute] of Object.entries(geometry.attributes)) {
                const size = attribute.itemSize;
                slice.setAttribute(name, new BufferAttribute(attribute.array.slice(start * size, (start + count) * size), size, attribute.normalized));
            }
        }
        return slice;
    }
    static batchable(object) {
        if (!(object instanceof Mesh) || object.constructor !== Mesh || object.userData.batch === false) {
            return false;
        }
        const geometry = object.geometry;
        return geometry.getAttribute("position") !== undefined && Object.keys(geometry.morphAttributes).length === 0;
    }
}
//# sourceMappingURL=Batcher.js.map