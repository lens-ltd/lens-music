import { AbstractEntity } from "./abstract.entity";
import { Column, Entity, OneToMany, Unique } from "typeorm";
import { RolePermission } from "./role-permission.entity";

@Entity('roles')
@Unique(['name'])
export class Role extends AbstractEntity {
    // NAME
    @Column({ name: 'name', nullable: false })
    name!: string;

    // DESCRIPTION
    @Column({ name: 'description', nullable: true })
    description: string;

    /** A role Lens ships with: it cannot be renamed or deleted, and the seed owns its permissions. */
    @Column({ name: 'is_system', type: 'boolean', default: false })
    isSystem!: boolean;

    /**
     * RELATIONS
     */

    // PERMISSIONS
    @OneToMany(() => RolePermission, (rolePermission) => rolePermission.role)
    permissions: RolePermission[];
}
